
const Notification = require("../models/Notification");
const User = require("../models/userModel");

// PERSONALIZE MESSAGE FOR EACH RECIPIENT
function personalizeMessage(message, recipientName) {
    if (!message || !recipientName) {
        return message;
    }

    const escapedName = recipientName.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

    const nameRegex = new RegExp(
        `\\b${escapedName}\\b`,
        "gi"
    );

    let personalized = message;

    personalized = personalized.replace(
        new RegExp(`\\b${escapedName}\\s+was\\b`, "gi"),
        "You were"
    );

    personalized = personalized.replace(
        new RegExp(`\\b${escapedName}\\s+is\\b`, "gi"),
        "You are"
    );

    personalized = personalized.replace(
        new RegExp(`\\b${escapedName}\\s+has\\b`, "gi"),
        "You have"
    );

    personalized = personalized.replace(
        new RegExp(`\\b${escapedName}'s\\b`, "gi"),
        "Your"
    );

    personalized = personalized.replace(
        nameRegex,
        "You"
    );

    return personalized;
}

async function notifyUsers(req, userIds, details = {}) {
    try {
        const uniqueIds = [
            ...new Set(
                (userIds || [])
                    .filter(Boolean)
                    .map(id => String(id))
            )
        ];

        const actorId = req.user?._id
            ? String(req.user._id)
            : null;

        // Do not notify the person performing the action
        const recipients = uniqueIds.filter(
            id => id !== actorId
        );

        if (!recipients.length) {
            return [];
        }

        // Get recipient names
        const users = await User.find({
            _id: { $in: recipients }
        }).select("name");

        const userNames = new Map(
            users.map(user => [
                String(user._id),
                user.name
            ])
        );

        // Create a separate notification for each recipient
        const notificationData = recipients.map(recipientId => {
            const recipientName = userNames.get(recipientId);

            let message = details.message ||
                "There is a new update.";

            // Optional recipient-specific message
            if (
                details.recipientMessages &&
                details.recipientMessages[recipientId]
            ) {
                message = details.recipientMessages[recipientId];
            } else {
                message = personalizeMessage(
                    message,
                    recipientName
                );
            }

            return {
                recipient: recipientId,
                sender: actorId,
                project: details.project || null,
                task: details.task || null,
                message,
                type: details.type || "General"
            };
        });

        // Save notifications
        const notifications = await Notification.insertMany(
            notificationData
        );

        const io = req.app.get("io");

        if (io) {
            notifications.forEach(notification => {
                const recipientId = String(
                    notification.recipient
                );

                // Send notification to the correct user
                io.to("user:" + recipientId).emit(
                    "notification:new",
                    notification
                );

                // Send related update event
                const eventName =
                    details.event || "task:updated";

                io.to("user:" + recipientId).emit(
                    eventName,
                    {
                        projectId: details.project
                            ? String(details.project)
                            : null,

                        taskId: details.task
                            ? String(details.task)
                            : null,

                        notificationId: String(
                            notification._id
                        )
                    }
                );
            });
        }

        return notifications;

    } catch (error) {
        console.error("NOTIFICATION ERROR:", error);
        throw error;
    }
}

module.exports = notifyUsers;
