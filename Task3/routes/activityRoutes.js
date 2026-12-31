
const express = require("express");
const router = express.Router();

const Activity = require("../models/Activity");
const Project = require("../models/Project");
const authMiddleware = require("../middleware/authMiddleware");

// Get activity timeline for a project
router.get("/:projectId", authMiddleware, async (req, res) => {
    try {
        const { projectId } = req.params;

        const project = await Project.findById(projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found"
            });
        }

        const isOwner = project.owner?.toString() === req.user.id;

        const isMember = project.members?.some(member =>
            (member.user?._id || member.user || member).toString() === req.user.id
        );

        if (!isOwner && !isMember) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this project"
            });
        }

        const activities = await Activity.find({ project: projectId })
            .populate("actor", "name email")
            .populate("task", "title")
            .sort({ createdAt: -1 })
            .limit(100);

        res.json({
            success: true,
            activities
        });

    } catch (error) {
        console.error("Activity timeline error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to load activity timeline"
        });
    }
});

module.exports = router;
