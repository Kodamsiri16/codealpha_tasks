
const express = require("express");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const Project = require("../models/Project");
const Task = require("../models/Task");
const User = require("../models/userModel");
const Comment = require("../models/Comment");
const Activity = require("../models/Activity");

const protect = require("../middleware/authMiddleware");
const logActivity = require("../utils/activity");
const notifyUsers = require("../utils/notify");

const router = express.Router();

router.use(protect);

const attachmentDirectory = path.join(
    __dirname,
    "..",
    "private_uploads",
    "tasks"
);

// FIND MEMBER ROLE
function getMembership(project, userId) {
    return project.members.find(
        member => String(member.user) === String(userId)
    );
}

function getRole(project, userId) {
    const membership = getMembership(project, userId);
    return membership ? membership.role : null;
}

// FIND PROJECT
async function findProject(projectId) {
    return Project.findById(projectId);
}

// CHECK PROJECT OWNER
function isOwner(project, userId) {
    return String(project.owner) === String(userId);
}

// =====================================
// 1. CREATE PROJECT
// =====================================
router.post("/create", async (req, res) => {
    try {
        const { name, description, category, deadline } = req.body;

        if (!name || !description) {
            return res.status(400).json({
                success: false,
                message: "Project name and description are required."
            });
        }

        const project = await Project.create({
            name: name.trim(),
            description: description.trim(),
            category: category || "General",
            deadline: deadline || null,
            owner: req.user._id,
            members: [{
                user: req.user._id,
                role: "Owner"
            }]
        });

        await logActivity(
            req,
            project,
            null,
            "Project created",
            `Created project "${project.name}".`
        );

        res.status(201).json({
            success: true,
            message: "Project created successfully!",
            project
        });

    } catch (error) {
        console.error("CREATE PROJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to create project.",
            error: error.message
        });
    }
});

// =====================================
// 2. GET ALL MY PROJECTS
// =====================================
router.get("/", async (req, res) => {
    try {
        const projects = await Project.find({
            "members.user": req.user._id
        })
            .populate("owner", "name email")
            .populate("members.user", "name email")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            count: projects.length,
            projects
        });

    } catch (error) {
        console.error("GET PROJECTS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch projects.",
            error: error.message
        });
    }
});

// =====================================
// 3. GET ONE PROJECT
// =====================================
router.get("/:projectId", async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId)
            .populate("owner", "name email")
            .populate("members.user", "name email");

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        const membership = project.members.find(member =>
            member.user &&
            String(member.user._id) === String(req.user._id)
        );

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You are not a project member."
            });
        }

        res.json({
            success: true,
            project,
            myRole: membership.role
        });

    } catch (error) {
        console.error("GET ONE PROJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to fetch project.",
            error: error.message
        });
    }
});

// =====================================
// 4. COMPLETE PROJECT
// OWNER ONLY
// ALL TASKS MUST BE COMPLETED
// =====================================
router.patch("/:projectId/complete", async (req, res) => {
    try {
        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Project Owner can complete this project."
            });
        }

        if (project.status === "Completed") {
            return res.status(400).json({
                success: false,
                message: "This project is already completed."
            });
        }

        const tasks = await Task.find({
            project: project._id
        }).select("status");

        if (tasks.length === 0) {
            return res.status(400).json({
                success: false,
                message: "A project must have at least one task before it can be completed."
            });
        }

        const incompleteCount = tasks.filter(
            task => task.status !== "Completed"
        ).length;

        if (incompleteCount > 0) {
            return res.status(400).json({
                success: false,
                message: `Cannot complete this project. ${incompleteCount} task(s) are still incomplete.`,
                incompleteTasks: incompleteCount
            });
        }

        project.status = "Completed";
        project.completedAt = new Date();

        await project.save();

        await logActivity(
            req,
            project,
            null,
            "Project completed",
            `The Owner marked "${project.name}" as completed.`
        );

        const memberIds = project.members.map(
            member => member.user
        );

        await notifyUsers(req, memberIds, {
            project: project._id,
            message: `Project "${project.name}" has been completed by the Owner.`,
            type: "Project Completed"
        });

        res.json({
            success: true,
            message: "Project completed successfully. All project members have been notified.",
            project
        });

    } catch (error) {
        console.error("COMPLETE PROJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to complete project.",
            error: error.message
        });
    }
});

// =====================================
// 5. ASSIGN PROJECT MANAGER
// OWNER ONLY
// =====================================
router.patch("/:projectId/manager", async (req, res) => {
    try {
        const { email } = req.body;

        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner can assign a Manager."
            });
        }

        if (!email || !email.trim()) {
            return res.status(400).json({
                success: false,
                message: "Manager email is required."
            });
        }

        const manager = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!manager) {
            return res.status(404).json({
                success: false,
                message: "No registered user found with this email."
            });
        }

        if (String(manager._id) === String(project.owner)) {
            return res.status(400).json({
                success: false,
                message: "Owner cannot be assigned as Manager."
            });
        }

        const existing = getMembership(project, manager._id);

        // Find the previous Manager before changing roles
        const previousManagerMembership = project.members.find(
            member =>
                member.role === "Manager" &&
                String(member.user) !== String(manager._id)
        );

        let previousManager = null;

        if (previousManagerMembership) {
            previousManager = await User.findById(
                previousManagerMembership.user
            ).select("name");
        }

        // Demote previous Manager
        project.members.forEach(member => {
            if (member.role === "Manager") {
                member.role = "Member";
            }
        });

        // Assign new Manager
        if (existing) {
            existing.role = "Manager";
        } else {
            project.members.push({
                user: manager._id,
                role: "Manager"
            });
        }

        await project.save();

        await logActivity(
            req,
            project,
            null,
            "Project Manager assigned",
            `${manager.name} was assigned as Project Manager.`
        );

        // Notify the new Manager and other members.
        // The previous Manager receives a separate demotion notification.
        const managerAssignmentRecipients = project.members
            .filter(member =>
                !previousManagerMembership ||
                String(member.user) !== String(previousManagerMembership.user)
            )
            .map(member => member.user);

        await notifyUsers(req, managerAssignmentRecipients, {
            project: project._id,
            message: `${manager.name} was assigned as Manager of ${project.name}.`,
            type: "Manager Assigned"
        });

        if (previousManager && previousManagerMembership) {
            await notifyUsers(req, [
                previousManagerMembership.user
            ], {
                project: project._id,
                message: `You are no longer the Manager of ${project.name}. ${manager.name} has been assigned as the new Manager.`,
                type: "Manager Role Changed"
            });
        }

        res.json({
            success: true,
            message: `${manager.name} assigned as Project Manager.`,
            project
        });

    } catch (error) {
        console.error("ASSIGN MANAGER ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to assign Manager.",
            error: error.message
        });
    }
});

// =====================================
// 6. MANAGER MEMBER-ADDING PERMISSION
// OWNER ONLY
// =====================================
router.patch("/:projectId/manager-permission", async (req, res) => {
    try {
        const { allow } = req.body;

        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner can change this permission."
            });
        }

        if (typeof allow !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "Permission must be true or false."
            });
        }

        project.allowManagerToAddMembers = allow;

        await project.save();

        await logActivity(
            req,
            project,
            null,
            "Manager permission changed",
            `Manager member-adding permission ${allow ? "enabled" : "disabled"}.`
        );

        res.json({
            success: true,
            message: allow
                ? "Manager can now add project members."
                : "Manager member-adding permission disabled.",
            project
        });

    } catch (error) {
        console.error("MANAGER PERMISSION ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update permission.",
            error: error.message
        });
    }
});

// =====================================
// 7. ADD PROJECT MEMBER
// OWNER OR PERMITTED MANAGER
// =====================================
router.post("/:projectId/members", async (req, res) => {
    try {
        const { email } = req.body;

        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        const myRole = getRole(project, req.user._id);

        const allowed =
            myRole === "Owner" ||
            (myRole === "Manager" &&
                project.allowManagerToAddMembers === true);

        if (!allowed) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission to add members."
            });
        }

        if (!email || !email.trim()) {
            return res.status(400).json({
                success: false,
                message: "Member email is required."
            });
        }

        const memberUser = await User.findOne({
            email: email.trim().toLowerCase()
        });

        if (!memberUser) {
            return res.status(404).json({
                success: false,
                message: "No registered user found with this email."
            });
        }

        const alreadyAdded = getMembership(project, memberUser._id);

        if (alreadyAdded) {
            return res.status(409).json({
                success: false,
                message: `${memberUser.name} is already in this project.`
            });
        }

        project.members.push({
            user: memberUser._id,
            role: "Member"
        });

        await project.save();

        await logActivity(
            req,
            project,
            null,
            "Member added",
            `${memberUser.name} was added to the project.`
        );

        // New member receives a personal notification
        await notifyUsers(req, [memberUser._id], {
            project: project._id,
            message: `You were added to project ${project.name}.`,
            type: "Project Invitation"
        });

        // Existing members receive the new member's name
        const existingMemberIds = project.members
            .filter(member =>
                String(member.user) !== String(memberUser._id)
            )
            .map(member => member.user);

        await notifyUsers(req, existingMemberIds, {
            project: project._id,
            message: `${memberUser.name} was added to project ${project.name}.`,
            type: "Project Member Added"
        });

        res.status(201).json({
            success: true,
            message: `${memberUser.name} added successfully.`,
            project
        });

    } catch (error) {
        console.error("ADD MEMBER ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to add member.",
            error: error.message
        });
    }
});

// =====================================
// 8. CHECK MEMBER TASKS BEFORE REMOVAL
// OWNER ONLY
// =====================================
router.get("/:projectId/members/:userId/removal-preview", async (req, res) => {
    try {
        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner can remove project members."
            });
        }

        const membership = getMembership(project, req.params.userId);

        if (!membership) {
            return res.status(404).json({
                success: false,
                message: "This user is not a project member."
            });
        }

        if (String(project.owner) === String(req.params.userId)) {
            return res.status(400).json({
                success: false,
                message: "Project Owner cannot be removed."
            });
        }

        const memberUser = await User.findById(req.params.userId)
            .select("name email");

        const incompleteTasks = await Task.find({
            project: project._id,
            assignedTo: req.params.userId,
            status: { $ne: "Completed" }
        }).select("title description status dueDate assignedTo");

        res.json({
            success: true,
            member: memberUser,
            role: membership.role,
            incompleteTaskCount: incompleteTasks.length,
            tasks: incompleteTasks,
            requiresReassignment: incompleteTasks.length > 0,
            message: incompleteTasks.length > 0
                ? "This person has incomplete tasks. Reassign them before removal."
                : "No incomplete tasks. This person can be removed."
        });

    } catch (error) {
        console.error("REMOVAL PREVIEW ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to check member tasks.",
            error: error.message
        });
    }
});

// =====================================
// 9. REMOVE MEMBER OR MANAGER
// OWNER ONLY
// INCOMPLETE TASKS MUST BE REASSIGNED
// =====================================
router.delete("/:projectId/members/:userId", async (req, res) => {
    try {
        const project = await findProject(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner can remove members."
            });
        }

        const userId = req.params.userId;

        if (String(project.owner) === String(userId)) {
            return res.status(400).json({
                success: false,
                message: "Owner cannot be removed."
            });
        }

        const memberExists = getMembership(project, userId);

        if (!memberExists) {
            return res.status(404).json({
                success: false,
                message: "This user is not a project member."
            });
        }

        const removedUser = await User.findById(userId)
            .select("name");

        const removedUserName = removedUser
            ? removedUser.name
            : "A member";

        const removedRole = memberExists.role;

        const incompleteTasks = await Task.find({
            project: project._id,
            assignedTo: userId,
            status: { $ne: "Completed" }
        }).select("_id title status dueDate assignedTo");

        const reassignments = req.body?.reassignments || {};

        if (
            incompleteTasks.length > 0 &&
            Object.keys(reassignments).length === 0
        ) {
            return res.status(409).json({
                success: false,
                requiresReassignment: true,
                message: "This person has incomplete tasks. Reassign all tasks before removing them.",
                memberRole: removedRole,
                tasks: incompleteTasks
            });
        }

        const validatedAssignments = [];

        for (const task of incompleteTasks) {
            const newAssigneeId = reassignments[String(task._id)];

            if (!newAssigneeId) {
                return res.status(400).json({
                    success: false,
                    message: `Please reassign the task "${task.title}" before removing this person.`,
                    taskId: task._id
                });
            }

            if (String(newAssigneeId) === String(userId)) {
                return res.status(400).json({
                    success: false,
                    message: "A task cannot be reassigned to the person being removed."
                });
            }

            const newMembership = getMembership(project, newAssigneeId);

            if (!newMembership) {
                return res.status(400).json({
                    success: false,
                    message: "Tasks can only be reassigned to existing project members."
                });
            }

            validatedAssignments.push({
                task,
                newAssigneeId
            });
        }

        for (const assignment of validatedAssignments) {
            await Task.updateOne(
                {
                    _id: assignment.task._id,
                    project: project._id,
                    assignedTo: userId
                },
                {
                    $set: {
                        assignedTo: assignment.newAssigneeId
                    }
                }
            );

            await logActivity(
                req,
                project,
                assignment.task._id,
                "Task reassigned before member removal",
                `"${assignment.task.title}" was reassigned before removing ${removedUserName}.`
            );

            await notifyUsers(req, [assignment.newAssigneeId], {
                project: project._id,
                task: assignment.task._id,
                message: `The task "${assignment.task.title}" was reassigned to you in ${project.name}.`,
                type: "Task Reassigned"
            });
        }

        project.members = project.members.filter(
            member => String(member.user) !== String(userId)
        );

        await project.save();

        await logActivity(
            req,
            project,
            null,
            removedRole === "Manager" ? "Manager removed" : "Member removed",
            `${removedUserName} was removed from "${project.name}".`
        );

        // Removed person receives a personal notification
        await notifyUsers(req, [userId], {
            project: project._id,
            message: `You were removed from ${project.name} by the Project Owner.`,
            type: removedRole === "Manager"
                ? "Manager Removed"
                : "Project Member Removed"
        });

        // Other members see the removed person's name
        const remainingMemberIds = project.members.map(
            member => member.user
        );

        await notifyUsers(req, remainingMemberIds, {
            project: project._id,
            message: `${removedUserName} was removed from ${project.name}.`,
            type: removedRole === "Manager"
                ? "Manager Removed"
                : "Project Member Removed"
        });

        res.json({
            success: true,
            message: `${removedRole} removed successfully. Reassigned tasks have been preserved.`,
            reassignedTaskCount: validatedAssignments.length
        });

    } catch (error) {
        console.error("REMOVE MEMBER ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to remove member.",
            error: error.message
        });
    }
});

// =====================================
// 10. OWNER CONTROLS MANAGER PERMISSIONS
// =====================================
router.patch("/:projectId/task-permissions", async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Owner can change Manager permissions."
            });
        }

        const {
            allowManagerToEditTasks,
            allowManagerToExtendDeadlines,
            allowManagerToReassignTasks
        } = req.body;

        if (
            typeof allowManagerToEditTasks !== "boolean" ||
            typeof allowManagerToExtendDeadlines !== "boolean" ||
            typeof allowManagerToReassignTasks !== "boolean"
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide all permission settings."
            });
        }

        project.allowManagerToEditTasks = allowManagerToEditTasks;
        project.allowManagerToExtendDeadlines = allowManagerToExtendDeadlines;
        project.allowManagerToReassignTasks = allowManagerToReassignTasks;

        await project.save();

        await logActivity(
            req,
            project,
            null,
            "Manager task permissions changed",
            "Owner updated the Manager task permissions."
        );

        res.json({
            success: true,
            message: "Manager permissions updated successfully.",
            project
        });

    } catch (error) {
        console.error("TASK PERMISSIONS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update Manager permissions.",
            error: error.message
        });
    }
});

// =====================================
// 11. PERMANENTLY DELETE PROJECT
// OWNER ONLY
// DELETE RELATED DATA AND FILES
// PRESERVE NOTIFICATIONS
// =====================================
router.delete("/:projectId", async (req, res) => {
    try {
        const { projectId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(projectId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID."
            });
        }

        const project = await findProject(projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found. It may already have been deleted."
            });
        }

        if (!isOwner(project, req.user._id)) {
            return res.status(403).json({
                success: false,
                message: "Only the Project Owner can permanently delete this project."
            });
        }

        const projectIdToDelete = project._id;
        const projectName = project.name;

        const memberIds = project.members.map(
            member => member.user
        );

        const tasks = await Task.find({
            project: projectIdToDelete
        }).select("attachments");

        const attachmentFileNames = [];

        for (const task of tasks) {
            for (const attachment of task.attachments || []) {
                const fileName = path.basename(
                    attachment.fileName || ""
                );

                if (fileName) {
                    attachmentFileNames.push(fileName);
                }
            }
        }

        const taskDeleteResult = await Task.deleteMany({
            project: projectIdToDelete
        });

        const commentDeleteResult = await Comment.deleteMany({
            project: projectIdToDelete
        });

        const activityDeleteResult = await Activity.deleteMany({
            project: projectIdToDelete
        });

        const projectDeleteResult = await Project.deleteOne({
            _id: projectIdToDelete,
            owner: req.user._id
        });

        if (projectDeleteResult.deletedCount !== 1) {
            return res.status(409).json({
                success: false,
                message: "Project could not be deleted. Please refresh and try again."
            });
        }

        for (const fileName of attachmentFileNames) {
            const filePath = path.join(
                attachmentDirectory,
                fileName
            );

            try {
                await fs.promises.unlink(filePath);
            } catch (fileError) {
                if (fileError.code !== "ENOENT") {
                    console.error(
                        "ATTACHMENT CLEANUP ERROR:",
                        fileError.message
                    );
                }
            }
        }

        // Preserve notification records after project deletion
        try {
            await notifyUsers(req, memberIds, {
                project: projectIdToDelete,
                message: `Project "${projectName}" has been permanently deleted by its Owner.`,
                type: "Project Deleted",
                event: "project:removed"
            });
        } catch (notificationError) {
            console.error(
                "PROJECT DELETE NOTIFICATION ERROR:",
                notificationError.message
            );
        }

        res.json({
            success: true,
            message: `Project "${projectName}" and its related data have been permanently deleted.`,
            deleted: {
                tasks: taskDeleteResult.deletedCount || 0,
                comments: commentDeleteResult.deletedCount || 0,
                activities: activityDeleteResult.deletedCount || 0,
                attachments: attachmentFileNames.length
            }
        });

    } catch (error) {
        console.error("DELETE PROJECT ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to delete project.",
            error: error.message
        });
    }
});

module.exports = router;