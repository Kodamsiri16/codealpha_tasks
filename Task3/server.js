const express = require("express");
const dotenv = require("dotenv");
const path = require("path");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

dotenv.config();

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const protect = require("./middleware/authMiddleware");
const projectRoutes = require("./routes/projectRoutes");
const taskRoutes = require("./routes/taskRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const projectInsightsRoutes = require("./routes/projectInsightsRoutes");
const activityRoutes = require("./routes/activityRoutes");

const Task = require("./models/Task");
const Project = require("./models/Project");
const Notification = require("./models/Notification");
const Activity = require("./models/Activity");
const User = require("./models/userModel");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 5000;

app.set("io", io);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API ROUTES

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectInsightsRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/activities", activityRoutes);

app.get("/api/auth/me", protect, (req, res) => {
    res.json({
        success: true,
        user: req.user
    });
});

// HOMEPAGE REDIRECT

app.get("/", (req, res) => {
    res.redirect("/login.html");
});

// STATIC FILES

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/status", (req, res) => {
    res.json({
        success: true,
        message: "FixTogether server is running!",
        database: "Connected"
    });
});

// SOCKET.IO AUTHENTICATION

io.use((socket, next) => {
    try {
        const token = socket.handshake.auth?.token;

        if (!token) {
            return next(new Error("Authentication required."));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const userId = decoded.id || decoded._id || decoded.userId;

        if (!userId) {
            return next(new Error("Invalid authentication token."));
        }

        socket.userId = String(userId);
        next();

    } catch (error) {
        next(new Error("Invalid authentication token."));
    }
});

// ONLINE USER TRACKING

const onlineUsers = new Map();

function getOnlineUserIds() {
    return [...onlineUsers.keys()];
}

io.on("connection", socket => {

    const userId = socket.userId;

    socket.join("user:" + userId);

    const wasAlreadyOnline = onlineUsers.has(userId);

    if (!onlineUsers.has(userId)) {
        onlineUsers.set(userId, new Set());
    }

    onlineUsers.get(userId).add(socket.id);

    console.log("Authenticated user connected:", userId);

    socket.emit("presence:update", {
        onlineUserIds: getOnlineUserIds()
    });

    if (!wasAlreadyOnline) {
        io.emit("presence:update", {
            userId,
            isOnline: true
        });
    }

    socket.on("disconnect", () => {

        const userSockets = onlineUsers.get(userId);

        if (userSockets) {

            userSockets.delete(socket.id);

            if (userSockets.size === 0) {

                onlineUsers.delete(userId);

                io.emit("presence:update", {
                    userId,
                    isOnline: false
                });
            }
        }

        console.log("User disconnected:", userId);
    });
});

// AUTOMATIC OVERDUE CHECKER

async function checkOverdueTasks() {

    try {

        const overdueTasks = await Task.find({
            dueDate: { $lt: new Date() },
            status: { $nin: ["Completed", "Overdue"] }
        });

        for (const task of overdueTasks) {

            task.status = "Overdue";
            await task.save();

            const project = await Project.findById(task.project);

            if (!project) continue;

            const assignedUser = await User.findById(
                task.assignedTo
            ).select("name");

            const managerIds = project.members
                .filter(member => member.role === "Manager")
                .map(member => String(member.user));

            const recipients = [
                String(task.assignedTo),
                String(project.owner),
                ...managerIds
            ].filter(Boolean);

            const uniqueRecipients = [
                ...new Set(recipients)
            ];

            const notifications = await Notification.insertMany(
                uniqueRecipients.map(recipient => {

                    let message;

                    if (
                        recipient === String(task.assignedTo)
                    ) {
                        message =
                            `Your task "${task.title}" in ${project.name} is now overdue.`;
                    } else {
                        const assignedName =
                            assignedUser?.name || "A member";

                        message =
                            `${assignedName}'s task "${task.title}" in ${project.name} is now overdue.`;
                    }

                    return {
                        recipient,
                        sender: null,
                        project: project._id,
                        task: task._id,
                        message,
                        type: "Task Overdue"
                    };
                })
            );

            // SEND REAL-TIME NOTIFICATIONS

            notifications.forEach(notification => {

                const recipientId = String(
                    notification.recipient
                );

                io.to("user:" + recipientId).emit(
                    "notification:new",
                    notification
                );

                io.to("user:" + recipientId).emit(
                    "task:updated",
                    {
                        projectId: String(project._id),
                        taskId: String(task._id)
                    }
                );

                io.to("user:" + recipientId).emit(
                    "deadline:updated",
                    {
                        projectId: String(project._id),
                        taskId: String(task._id),
                        status: "Overdue"
                    }
                );
            });

            // SAVE ACTIVITY HISTORY

            if (task.assignedBy) {

                const activity = await Activity.create({
                    project: project._id,
                    task: task._id,
                    actor: task.assignedBy,
                    action: "Task became overdue",
                    details:
                        `"${task.title}" passed its deadline and is now overdue.`
                });

                uniqueRecipients.forEach(userId => {

                    io.to("user:" + userId).emit(
                        "activity:new",
                        {
                            projectId: String(project._id),
                            activityId: String(activity._id),
                            taskId: String(task._id),
                            action: "Task became overdue"
                        }
                    );
                });
            }

            // NOTIFY PROJECT PAGES

            uniqueRecipients.forEach(userId => {

                io.to("user:" + userId).emit(
                    "project:updated",
                    {
                        projectId: String(project._id),
                        taskId: String(task._id),
                        action: "Task became overdue"
                    }
                );
            });
        }

    } catch (error) {

        console.error(
            "OVERDUE CHECK ERROR:",
            error.message
        );
    }
}

// START SERVER

const startServer = async () => {

    try {

        await connectDB();

        await checkOverdueTasks();

        setInterval(
            checkOverdueTasks,
            60 * 1000
        );

        server.listen(PORT, () => {
            console.log(
                `FixTogether server running at http://localhost:${PORT}`
            );
        });

    } catch (error) {

        console.error(
            "Server startup failed:",
            error.message
        );
    }
};

startServer();