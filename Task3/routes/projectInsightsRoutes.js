const express = require("express");
const Project = require("../models/Project");
const Task = require("../models/Task");
const Activity = require("../models/Activity");
const protect = require("../middleware/authMiddleware");

const router = express.Router();
router.use(protect);

async function getMemberProject(projectId, userId) {
    const project = await Project.findById(projectId)
        .populate("members.user", "name email")
        .populate("owner", "name email");
    if (!project) return { project: null, role: null };

    const membership = project.members.find(member =>
        String(member.user?._id || member.user) === String(userId)
    );
    if (!membership) return { project, role: null };
    return { project, role: membership.role };
}

// GET PROJECT ANALYTICS + MEMBER WORKLOAD
router.get("/:projectId/analytics", async (req, res) => {
    try {
        const { project, role } = await getMemberProject(req.params.projectId, req.user._id);
        if (!project) return res.status(404).json({ success: false, message: "Project not found." });
        if (!role) return res.status(403).json({ success: false, message: "You are not a project member." });

        const tasks = await Task.find({ project: project._id }).populate("assignedTo", "name email");
        const total = tasks.length;
        const completed = tasks.filter(task => task.status === "Completed").length;
        const overdue = tasks.filter(task => task.status === "Overdue").length;
        const inProgress = tasks.filter(task => task.status === "In Progress").length;
        const toDo = tasks.filter(task => task.status === "To Do").length;

        const memberStats = project.members.map(member => {
            const user = member.user;
            const memberTasks = tasks.filter(task =>
                String(task.assignedTo?._id || task.assignedTo) === String(user?._id || user)
            );
            const done = memberTasks.filter(task => task.status === "Completed").length;
            return {
                userId: String(user?._id || user),
                name: user?.name || user?.email || "Member",
                role: member.role,
                total: memberTasks.length,
                completed: done,
                pending: memberTasks.filter(task => task.status === "To Do").length,
                inProgress: memberTasks.filter(task => task.status === "In Progress").length,
                overdue: memberTasks.filter(task => task.status === "Overdue").length,
                completionRate: memberTasks.length ? Math.round(done / memberTasks.length * 100) : 0
            };
        });

        res.json({
            success: true,
            project: { _id: project._id, name: project.name, deadline: project.deadline },
            summary: {
                total, completed, overdue, inProgress, toDo,
                completionRate: total ? Math.round(completed / total * 100) : 0
            },
            memberStats
        });
    } catch (error) {
        console.error("PROJECT ANALYTICS ERROR:", error);
        res.status(500).json({ success: false, message: "Unable to load project analytics." });
    }
});

// GET PROJECT ACTIVITY TIMELINE
router.get("/:projectId/activity", async (req, res) => {
    try {
        const { project, role } = await getMemberProject(req.params.projectId, req.user._id);
        if (!project) return res.status(404).json({ success: false, message: "Project not found." });
        if (!role) return res.status(403).json({ success: false, message: "You are not a project member." });

        const activities = await Activity.find({ project: project._id })
            .populate("actor", "name email")
            .populate("task", "title")
            .sort({ createdAt: -1 })
            .limit(100);

        res.json({ success: true, activities });
    } catch (error) {
        console.error("PROJECT ACTIVITY ERROR:", error);
        res.status(500).json({ success: false, message: "Unable to load project activity." });
    }
});

module.exports = router;
