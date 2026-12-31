
const Activity = require("../models/Activity");

async function logActivity(req, project, task, action, details = "") {
    if (!project || !req.user?._id) {
        return null;
    }

    const projectId = project._id || project;
    const taskId = task?._id || task || null;

    // Save activity in database
    const activity = await Activity.create({
        project: projectId,
        task: taskId,
        actor: req.user._id,
        action,
        details
    });

    const io = req.app.get("io");

    if (io && project.members) {
        const recipients = [
            ...new Set(
                project.members.map(member =>
                    String(member.user?._id || member.user)
                )
            )
        ];

        recipients.forEach(userId => {
            // Notify project members about new activity
            io.to("user:" + userId).emit("activity:new", {
                projectId: String(projectId),
                activityId: String(activity._id),
                taskId: taskId ? String(taskId) : null,
                action,
                details
            });

            // Notify pages that project information changed
            io.to("user:" + userId).emit("project:updated", {
                projectId: String(projectId),
                action,
                activityId: String(activity._id)
            });

            // Keep existing task update event for compatibility
            io.to("user:" + userId).emit("task:updated", {
                projectId: String(projectId),
                taskId: taskId ? String(taskId) : null
            });
        });
    }

    return activity;
}

module.exports = logActivity;
