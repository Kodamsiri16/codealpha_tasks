const express = require("express");
const Task = require("../models/Task");
const Project = require("../models/Project");
const Comment = require("../models/Comment");
const User = require("../models/userModel");
const StoredFile = require("../models/StoredFile");
const protect = require("../middleware/authMiddleware");
const notifyUsers = require("../utils/notify");
const logActivity = require("../utils/activity");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();

router.use(protect);

// LEGACY ATTACHMENT DIRECTORY
// Retained for compatibility with existing local files.

const attachmentDirectory = path.join(
    __dirname,
    "..",
    "private_uploads",
    "tasks"
);

fs.mkdirSync(attachmentDirectory, { recursive: true });

// CLOUD FILE UPLOAD SETTINGS

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024
    },
    fileFilter: (req, file, callback) => {
        const allowed = /^(image\/(png|jpeg|jpg|gif|webp)|application\/pdf|text\/plain|application\/(msword|vnd.openxmlformats-officedocument.wordprocessingml.document|vnd.ms-excel|vnd.openxmlformats-officedocument.spreadsheetml.sheet|vnd.ms-powerpoint|vnd.openxmlformats-officedocument.presentationml.presentation|zip|x-zip-compressed))$/i;

        if (allowed.test(file.mimetype)) {
            return callback(null, true);
        }

        callback(
            new Error(
                "Unsupported file type. Upload an image, PDF, Office document, ZIP or text file."
            )
        );
    }
});

function getMembership(project, userId) {
    return project.members.find(
        member => String(member.user) === String(userId)
    );
}

function getRole(project, userId) {
    return getMembership(project, userId)?.role || null;
}

function getProjectUserIds(project) {
    return project.members.map(member => member.user);
}

function getOwnerAndManagerIds(project) {
    const managerIds = project.members
        .filter(member => member.role === "Manager")
        .map(member => member.user);

    return [project.owner, ...managerIds];
}

function canManageTasks(project, userId) {
    const role = getRole(project, userId);

    return role === "Owner" ||
        (role === "Manager" && project.allowManagerToEditTasks);
}

// =====================================
// CREATE TASK
// OWNER OR MANAGER ONLY
// =====================================

router.post("/create", async (req, res) => {
    try {
        const {
            projectId,
            title,
            description,
            assignedTo,
            dueDate,
            priority
        } = req.body;

        if (!projectId || !title?.trim() || !assignedTo) {
            return res.status(400).json({
                success: false,
                message: "Project, task title and assigned member are required."
            });
        }

        const project = await Project.findById(projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (project.status === "Completed") {
            return res.status(400).json({
                success: false,
                message: "Tasks cannot be created in a completed project."
            });
        }

        const role = getRole(project, req.user._id);

        if (!["Owner", "Manager"].includes(role)) {
            return res.status(403).json({
                success: false,
                message: "Only Owner or Manager can create tasks."
            });
        }

        if (!getMembership(project, assignedTo)) {
            return res.status(400).json({
                success: false,
                message: "Assigned user must be a project member."
            });
        }

        const cleanTitle = title.trim();
        const titleKey = cleanTitle.toLowerCase();

        const duplicate = await Task.findOne({
            project: projectId,
            assignedTo,
            titleKey
        });

        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: "This task is already assigned to this member."
            });
        }

        const task = await Task.create({
            title: cleanTitle,
            titleKey,
            description: description || "",
            project: projectId,
            assignedTo,
            assignedBy: req.user._id,
            dueDate: dueDate || null,
            priority: priority || "Medium"
        });

        await notifyUsers(req, [assignedTo], {
            project: projectId,
            task: task._id,
            message: `You have been assigned a new task: ${cleanTitle}`,
            type: "Task Assigned"
        });

        await logActivity(
            req,
            project,
            task,
            "Task created",
            `Assigned "${cleanTitle}" to a project member.`
        );

        const populatedTask = await Task.findById(task._id)
            .populate("assignedTo", "name email")
            .populate("assignedBy", "name email");

        res.status(201).json({
            success: true,
            message: "Task created and assigned successfully!",
            task: populatedTask
        });

    } catch (error) {
        console.error("CREATE TASK ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to create task.",
            error: error.message
        });
    }
});

// =====================================
// GET MY TASKS
// =====================================

router.get("/my", async (req, res) => {
    try {
        const tasks = await Task.find({
            assignedTo: req.user._id
        })
            .populate("project", "name")
            .populate("assignedBy", "name email")
            .sort({ createdAt: -1 });

        // Overdue status and notifications are handled
        // by the centralized overdue checker in server.js.

        res.json({
            success: true,
            count: tasks.length,
            tasks
        });

    } catch (error) {
        console.error("GET MY TASKS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch your tasks."
        });
    }
});

// =====================================
// GET ALL TASKS IN A PROJECT
// =====================================

router.get("/project/:projectId", async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!getMembership(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        const tasks = await Task.find({
            project: project._id
        })
            .populate("assignedTo", "name email")
            .populate("assignedBy", "name email")
            .sort({ createdAt: -1 });

        // Do not save Overdue status here.
        // The centralized checker in server.js must detect
        // the transition and send the required notifications.

        tasks.sort((a, b) => {
            const aMine =
                String(a.assignedTo?._id) === String(req.user._id);

            const bMine =
                String(b.assignedTo?._id) === String(req.user._id);

            if (aMine && !bMine) return -1;
            if (!aMine && bMine) return 1;

            return new Date(b.createdAt) - new Date(a.createdAt);
        });

        res.json({
            success: true,
            count: tasks.length,
            tasks
        });

    } catch (error) {
        console.error("GET PROJECT TASKS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch project tasks.",
            error: error.message
        });
    }
});

// =====================================
// UPDATE TASK STATUS
// ASSIGNED MEMBER ONLY
// =====================================

router.patch("/:taskId/status", async (req, res) => {
    try {
        const { status } = req.body;

        if (!["To Do", "In Progress", "Completed"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid task status."
            });
        }

        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);

        if (!project || !getMembership(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        if (String(task.assignedTo) !== String(req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the assigned member can update task status."
            });
        }

        if (
            task.dueDate &&
            new Date(task.dueDate) < new Date() &&
            status === "To Do"
        ) {
            // Do not save Overdue here.
            // The server.js checker must detect it and notify users.

            return res.status(400).json({
                success: false,
                message: "This task is overdue. You can mark it In Progress or Completed."
            });
        }

        task.status = status;
        await task.save();

        await notifyUsers(req, getProjectUserIds(project), {
            project: project._id,
            task: task._id,
            message: status === "Completed"
                ? `${task.title} has been completed.`
                : `${task.title} status changed to ${status}.`,
            type: status === "Completed"
                ? "Task Completed"
                : "Task Status Updated"
        });

        await logActivity(
            req,
            project,
            task,
            "Task status changed",
            `${task.title} was marked ${status}.`
        );

        res.json({
            success: true,
            message: "Task status updated.",
            task
        });

    } catch (error) {
        console.error("UPDATE TASK STATUS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update task status.",
            error: error.message
        });
    }
});

// =====================================
// EDIT TASK DETAILS
// OWNER OR PERMITTED MANAGER
// =====================================

router.patch("/:taskId/edit", async (req, res) => {
    try {
        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);
        const role = project && getRole(project, req.user._id);

        if (!project || !role) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        if (!canManageTasks(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Manager needs Owner permission to edit tasks."
            });
        }

        const { title, description, priority, dueDate } = req.body;

        if (title !== undefined) {
            if (!title.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Task title cannot be empty."
                });
            }

            task.title = title.trim();
            task.titleKey = title.trim().toLowerCase();
        }

        if (description !== undefined) {
            task.description = description;
        }

        if (priority !== undefined) {
            if (!["Low", "Medium", "High"].includes(priority)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid priority."
                });
            }

            task.priority = priority;
        }

        if (dueDate !== undefined) {
            task.deadlineHistory.push({
                oldDeadline: task.dueDate,
                newDeadline: dueDate || null,
                changedBy: req.user._id
            });

            task.dueDate = dueDate || null;
        }

        // If a previously overdue task gets a future deadline,
        // move it back to In Progress.
        // Do not set Overdue here; server.js handles that transition.

        if (
            task.status === "Overdue" &&
            task.dueDate &&
            new Date(task.dueDate) >= new Date()
        ) {
            task.status = "In Progress";
        }

        await task.save();

        const editRecipients = [
            task.assignedTo,
            project.owner
        ];

        const editMessage =
            `Task "${task.title}" details were updated in ${project.name}.`;

        const editRecipientMessages = {};

        editRecipientMessages[String(task.assignedTo)] =
            `Your task "${task.title}" details were updated in ${project.name}.`;

        editRecipientMessages[String(project.owner)] =
            `Task "${task.title}" assigned to a member was updated in ${project.name}.`;

        await notifyUsers(req, editRecipients, {
            project: project._id,
            task: task._id,
            message: editMessage,
            recipientMessages: editRecipientMessages,
            type: "Task Updated"
        });

        await logActivity(
            req,
            project,
            task,
            "Task edited",
            `Updated details for "${task.title}".`
        );

        res.json({
            success: true,
            message: "Task updated successfully.",
            task
        });

    } catch (error) {
        console.error("EDIT TASK ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to edit task.",
            error: error.message
        });
    }
});

// =====================================
// ADD COMMENT
// =====================================

router.post("/:taskId/comments", async (req, res) => {
    try {
        const message = (req.body.message || "").trim();

        if (!message) {
            return res.status(400).json({
                success: false,
                message: "Comment cannot be empty."
            });
        }

        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);

        if (!project || !getMembership(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only project members can comment."
            });
        }

        const previousCommenterIds = await Comment.distinct("user", {
            task: task._id
        });

        const comment = await Comment.create({
            task: task._id,
            project: project._id,
            user: req.user._id,
            message
        });

        const commentRecipients = [
            task.assignedTo,
            ...getOwnerAndManagerIds(project),
            ...previousCommenterIds
        ];

        await notifyUsers(req, commentRecipients, {
            project: project._id,
            task: task._id,
            message: `${req.user.name} commented on task "${task.title}".`,
            type: "New Comment",
            event: "comment:new"
        });

        await logActivity(
            req,
            project,
            task,
            "Comment added",
            `${req.user.name} commented on "${task.title}".`
        );

        const populated = await Comment.findById(comment._id)
            .populate("user", "name email");

        res.status(201).json({
            success: true,
            comment: populated
        });

    } catch (error) {
        console.error("ADD COMMENT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to add comment."
        });
    }
});

// =====================================
// GET COMMENTS
// =====================================

router.get("/:taskId/comments", async (req, res) => {
    try {
        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);

        if (!project || !getMembership(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        const comments = await Comment.find({
            task: task._id
        })
            .populate("user", "name email")
            .sort({ createdAt: 1 });

        res.json({
            success: true,
            comments
        });

    } catch (error) {
        console.error("GET COMMENTS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to load comments."
        });
    }
});

// =====================================
// SUBMIT DEADLINE REASON
// ASSIGNED MEMBER ONLY
// =====================================

router.post("/:taskId/deadline-reason", async (req, res) => {
    try {
        const reason = (req.body.reason || "").trim();

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: "Please enter a reason."
            });
        }

        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);
        const role = project && getRole(project, req.user._id);

        if (!project || !role) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        if (String(task.assignedTo) !== String(req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the assigned member can submit a deadline reason."
            });
        }

        if (task.status !== "Overdue") {
            return res.status(400).json({
                success: false,
                message: "You can submit a reason after the task becomes overdue."
            });
        }

        const pendingReason = task.deadlineReasons.find(
            item => item.reviewStatus === "Pending"
        );

        if (pendingReason) {
            return res.status(409).json({
                success: false,
                message: "You already have a reason waiting for review."
            });
        }

        task.deadlineReasons.push({
            reason,
            submittedBy: req.user._id
        });

        await task.save();

        await notifyUsers(req, getOwnerAndManagerIds(project), {
            project: project._id,
            task: task._id,
            message: `${req.user.name} submitted a deadline reason for task "${task.title}" in ${project.name}.`,
            type: "Deadline Reason"
        });

        await logActivity(
            req,
            project,
            task,
            "Deadline reason submitted",
            `${req.user.name} submitted a reason for "${task.title}".`
        );

        res.status(201).json({
            success: true,
            message: "Your reason has been submitted for review.",
            task
        });

    } catch (error) {
        console.error("SUBMIT DEADLINE REASON ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to submit deadline reason."
        });
    }
});

// =====================================
// OWNER OR PERMITTED MANAGER REVIEWS REASON
// =====================================

router.patch("/:taskId/deadline-review", async (req, res) => {
    try {
        const {
            action,
            newDueDate,
            newMemberId,
            reviewMessage
        } = req.body;

        if (!["extend", "reassign", "reject"].includes(action)) {
            return res.status(400).json({
                success: false,
                message: "Invalid review action."
            });
        }

        const task = await Task.findById(req.params.taskId);

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const project = await Project.findById(task.project);
        const role = project && getRole(project, req.user._id);

        if (!project || !role) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        if (!["Owner", "Manager"].includes(role)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner or Manager can review deadline reasons."
            });
        }

        const isOwner = role === "Owner";

        if (
            action === "extend" &&
            !isOwner &&
            !(role === "Manager" && project.allowManagerToExtendDeadlines)
        ) {
            return res.status(403).json({
                success: false,
                message: "Owner permission is required to extend deadlines."
            });
        }

        if (
            action === "reassign" &&
            !isOwner &&
            !(role === "Manager" && project.allowManagerToReassignTasks)
        ) {
            return res.status(403).json({
                success: false,
                message: "Owner permission is required to reassign tasks."
            });
        }

        const pendingReason = task.deadlineReasons
            .slice()
            .reverse()
            .find(item => item.reviewStatus === "Pending");

        if (!pendingReason) {
            return res.status(400).json({
                success: false,
                message: "There is no pending reason to review."
            });
        }

        const previousMemberId = String(task.assignedTo);
        const submitterId = String(pendingReason.submittedBy);

        if (action === "extend") {
            if (!newDueDate || new Date(newDueDate) <= new Date()) {
                return res.status(400).json({
                    success: false,
                    message: "Choose a future deadline."
                });
            }

            task.deadlineHistory.push({
                oldDeadline: task.dueDate,
                newDeadline: newDueDate,
                changedBy: req.user._id
            });

            task.dueDate = newDueDate;
            task.status = "In Progress";

            pendingReason.reviewStatus = "Approved";
            pendingReason.reviewedBy = req.user._id;
            pendingReason.reviewMessage =
                reviewMessage || "Deadline extended.";
            pendingReason.reviewedAt = new Date();
        }

        let newAssignee = null;

        if (action === "reassign") {
            if (!newMemberId) {
                return res.status(400).json({
                    success: false,
                    message: "Choose another project member."
                });
            }

            if (String(newMemberId) === previousMemberId) {
                return res.status(400).json({
                    success: false,
                    message: "Choose a different member."
                });
            }

            if (!getMembership(project, newMemberId)) {
                return res.status(400).json({
                    success: false,
                    message: "New assignee must be a project member."
                });
            }

            const duplicate = await Task.findOne({
                _id: { $ne: task._id },
                project: project._id,
                assignedTo: newMemberId,
                titleKey: task.titleKey
            });

            if (duplicate) {
                return res.status(409).json({
                    success: false,
                    message: "This member already has a task with the same title."
                });
            }

            newAssignee = await User.findById(newMemberId).select("name");

            if (!newAssignee) {
                return res.status(404).json({
                    success: false,
                    message: "Selected member not found."
                });
            }

            task.reassignmentHistory.push({
                previousMember: task.assignedTo,
                newMember: newMemberId,
                changedBy: req.user._id,
                reason: pendingReason.reason
            });

            task.assignedTo = newMemberId;
            task.assignedBy = req.user._id;

            // Keep the task eligible for the centralized overdue checker.
            // It will mark it Overdue and notify the new assignee if necessary.
            task.status = "To Do";

            pendingReason.reviewStatus = "Rejected";
            pendingReason.reviewedBy = req.user._id;
            pendingReason.reviewMessage =
                reviewMessage || "Task reassigned to another member.";
            pendingReason.reviewedAt = new Date();
        }

        if (action === "reject") {
            pendingReason.reviewStatus = "Rejected";
            pendingReason.reviewedBy = req.user._id;
            pendingReason.reviewMessage =
                reviewMessage || "Reason rejected.";
            pendingReason.reviewedAt = new Date();
        }

        await task.save();

        await logActivity(
            req,
            project,
            task,
            action === "extend"
                ? "Deadline extended"
                : action === "reassign"
                    ? "Task reassigned"
                    : "Deadline reason rejected",
            reviewMessage || `Deadline review action: ${action}.`
        );

        if (action === "extend") {
            const message =
                `Your deadline request for task "${task.title}" was approved.`;

            await notifyUsers(req, [submitterId], {
                project: project._id,
                task: task._id,
                message,
                type: "Deadline Approved"
            });
        }

        if (action === "reject") {
            const message =
                `Your deadline request for task "${task.title}" was rejected.`;

            await notifyUsers(req, [submitterId], {
                project: project._id,
                task: task._id,
                message,
                type: "Deadline Rejected"
            });
        }

        if (action === "reassign") {
            const newAssigneeId = String(newMemberId);

            const recipientMessages = {};

            recipientMessages[newAssigneeId] =
                `You have been assigned task "${task.title}" in ${project.name}.`;

            recipientMessages[submitterId] =
                `Your task "${task.title}" was reassigned to ${newAssignee.name}.`;

            await notifyUsers(
                req,
                [newAssigneeId, submitterId],
                {
                    project: project._id,
                    task: task._id,
                    message: `Task "${task.title}" was reassigned in ${project.name}.`,
                    recipientMessages,
                    type: "Task Reassigned"
                }
            );
        }

        res.json({
            success: true,
            message: "Deadline reason reviewed successfully.",
            task
        });

    } catch (error) {
        console.error("DEADLINE REVIEW ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to review deadline reason.",
            error: error.message
        });
    }
});

// =====================================
// UPLOAD TASK ATTACHMENT
// =====================================

function handleAttachmentUpload(req, res, next) {
    upload.single("file")(req, res, error => {
        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message || "Unable to upload file."
            });
        }

        next();
    });
}

router.post(
    "/:taskId/attachments",
    handleAttachmentUpload,
    async (req, res) => {
        let storedFile = null;
        let attachmentSaved = false;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Choose a file to upload."
                });
            }

            const task = await Task.findById(req.params.taskId);

            if (!task) {
                return res.status(404).json({
                    success: false,
                    message: "Task not found."
                });
            }

            const project = await Project.findById(task.project);

            if (!project || !getMembership(project, req.user._id)) {
                return res.status(403).json({
                    success: false,
                    message: "Only project members can upload attachments."
                });
            }

            if (String(task.assignedTo) !== String(req.user._id)) {
                return res.status(403).json({
                    success: false,
                    message: "Only the assigned member can upload files to this task."
                });
            }

            // STORE FILE IN MONGODB ATLAS

            storedFile = await StoredFile.create({
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: req.file.size,
                data: req.file.buffer,
                kind: "task",
                uploadedBy: req.user._id
            });

            task.attachments.push({
                originalName: req.file.originalname,
                fileName: String(storedFile._id),
                mimeType: req.file.mimetype,
                size: req.file.size,
                uploadedBy: req.user._id
            });

            await task.save();
            attachmentSaved = true;

            await logActivity(
                req,
                project,
                task,
                "File attached",
                `${req.user.name} uploaded "${req.file.originalname}".`
            );

            await notifyUsers(
                req,
                getOwnerAndManagerIds(project),
                {
                    project: project._id,
                    task: task._id,
                    message: `${req.user.name} uploaded "${req.file.originalname}" to task "${task.title}".`,
                    type: "File Attached"
                }
            );

            res.status(201).json({
                success: true,
                message: "File uploaded successfully.",
                attachments: task.attachments
            });

        } catch (error) {
            // Remove the file only if saving the task reference failed.
            // Once attached to the task, preserve it even if a later
            // activity or notification operation encounters an error.

            if (storedFile && !attachmentSaved) {
                await StoredFile.findByIdAndDelete(
                    storedFile._id
                ).catch(() => {});
            }

            console.error("ATTACHMENT UPLOAD ERROR:", error);

            res.status(500).json({
                success: false,
                message: error.message || "Unable to upload attachment."
            });
        }
    }
);

// =====================================
// DOWNLOAD TASK ATTACHMENT
// ALL PROJECT MEMBERS
// =====================================

router.get(
    "/:taskId/attachments/:attachmentId/download",
    async (req, res) => {
        try {
            const task = await Task.findById(req.params.taskId);

            if (!task) {
                return res.status(404).json({
                    success: false,
                    message: "Task not found."
                });
            }

            const project = await Project.findById(task.project);

            if (!project || !getMembership(project, req.user._id)) {
                return res.status(403).json({
                    success: false,
                    message: "Only project members can download attachments."
                });
            }

            const attachment = task.attachments.id(
                req.params.attachmentId
            );

            if (!attachment) {
                return res.status(404).json({
                    success: false,
                    message: "Attachment not found."
                });
            }

            // NEW: DOWNLOAD FROM MONGODB ATLAS

            const fileName = String(attachment.fileName || "");

            if (/^[a-f\d]{24}$/i.test(fileName)) {
                const storedFile = await StoredFile.findOne({
                    _id: fileName,
                    kind: "task"
                }).select("mimeType size data");

                if (storedFile) {
                    res.set({
                        "Content-Type": storedFile.mimeType,
                        "Content-Length": String(storedFile.size),
                        "Cache-Control": "private, no-store",
                        "X-Content-Type-Options": "nosniff"
                    });

                    return res
                        .attachment(attachment.originalName)
                        .send(storedFile.data);
                }
            }

            // LEGACY: SUPPORT OLD LOCAL ATTACHMENTS

            const filePath = path.join(
                attachmentDirectory,
                path.basename(fileName)
            );

            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    message: "The uploaded file is no longer available."
                });
            }

            return res.download(
                filePath,
                attachment.originalName
            );

        } catch (error) {
            console.error("ATTACHMENT DOWNLOAD ERROR:", error);

            res.status(500).json({
                success: false,
                message: "Unable to download attachment."
            });
        }
    }
);

// =====================================
// REMOVE TASK ATTACHMENT
// UPLOADER OR PROJECT OWNER ONLY
// =====================================

router.delete(
    "/:taskId/attachments/:attachmentId",
    async (req, res) => {
        try {
            const task = await Task.findById(req.params.taskId);

            if (!task) {
                return res.status(404).json({
                    success: false,
                    message: "Task not found."
                });
            }

            const project = await Project.findById(task.project);

            if (!project || !getMembership(project, req.user._id)) {
                return res.status(403).json({
                    success: false,
                    message: "You are not a project member."
                });
            }

            const attachment = task.attachments.id(
                req.params.attachmentId
            );

            if (!attachment) {
                return res.status(404).json({
                    success: false,
                    message: "Attachment not found."
                });
            }

            const isOwner =
                getRole(project, req.user._id) === "Owner";

            const isUploader =
                String(attachment.uploadedBy) === String(req.user._id);

            if (!isOwner && !isUploader) {
                return res.status(403).json({
                    success: false,
                    message: "Only the uploader or Project Owner can remove this file."
                });
            }

            const fileName = String(attachment.fileName || "");
            const removedFileName = attachment.originalName;

            task.attachments.pull(req.params.attachmentId);

            await task.save();

            // NEW: REMOVE FILE FROM MONGODB ATLAS

            if (/^[a-f\d]{24}$/i.test(fileName)) {
                const deletedFile = await StoredFile.findOneAndDelete({
                    _id: fileName,
                    kind: "task"
                });

                // LEGACY FALLBACK WHEN NO CLOUD FILE EXISTS

                if (!deletedFile) {
                    const legacyPath = path.join(
                        attachmentDirectory,
                        path.basename(fileName)
                    );

                    try {
                        await fs.promises.unlink(legacyPath);
                    } catch (fileError) {
                        if (fileError.code !== "ENOENT") {
                            console.error(
                                "ATTACHMENT FILE DELETE ERROR:",
                                fileError
                            );
                        }
                    }
                }

            } else {
                // OLD LOCAL ATTACHMENT

                const filePath = path.join(
                    attachmentDirectory,
                    path.basename(fileName)
                );

                try {
                    await fs.promises.unlink(filePath);
                } catch (fileError) {
                    if (fileError.code !== "ENOENT") {
                        console.error(
                            "ATTACHMENT FILE DELETE ERROR:",
                            fileError
                        );
                    }
                }
            }

            await logActivity(
                req,
                project,
                task,
                "File removed",
                `${req.user.name} removed "${removedFileName}".`
            );

            const io = req.app.get("io");

            if (io) {
                getProjectUserIds(project).forEach(userId => {
                    io.to("user:" + String(userId)).emit(
                        "task:updated",
                        {
                            projectId: String(project._id),
                            taskId: String(task._id)
                        }
                    );
                });
            }

            return res.json({
                success: true,
                message: "File removed successfully."
            });

        } catch (error) {
            console.error("ATTACHMENT REMOVE ERROR:", error);

            res.status(500).json({
                success: false,
                message: "Unable to remove attachment."
            });
        }
    }
);

module.exports = router;