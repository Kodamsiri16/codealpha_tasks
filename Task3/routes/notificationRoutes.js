
const express = require("express");
const router = express.Router();

const Notification = require("../models/Notification");
const protect = require("../middleware/authMiddleware");

// GET ALL NOTIFICATIONS
router.get("/", protect, async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipient: req.user._id
        })
            .populate("sender", "name email")
            .populate("project", "name")
            .populate("task", "title")
            .sort({ createdAt: -1 })
            .limit(100);

        const unreadCount = await Notification.countDocuments({
            recipient: req.user._id,
            isRead: false
        });

        res.json({
            success: true,
            notifications,
            unreadCount
        });

    } catch (error) {
        console.error("GET NOTIFICATIONS ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to load notifications."
        });
    }
});

// MARK ONE NOTIFICATION AS READ
router.patch("/:id/read", protect, async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            {
                _id: req.params.id,
                recipient: req.user._id
            },
            {
                isRead: true
            },
            {
                new: true
            }
        );

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        const io = req.app.get("io");

        if (io) {
            io.to("user:" + String(req.user._id)).emit(
                "notification:read",
                {
                    notificationId: String(notification._id)
                }
            );
        }

        res.json({
            success: true,
            message: "Notification marked as read.",
            notification
        });

    } catch (error) {
        console.error("MARK NOTIFICATION READ ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to update notification."
        });
    }
});

// MARK ALL NOTIFICATIONS AS READ
router.patch("/read-all", protect, async (req, res) => {
    try {
        await Notification.updateMany(
            {
                recipient: req.user._id,
                isRead: false
            },
            {
                isRead: true
            }
        );

        const io = req.app.get("io");

        if (io) {
            io.to("user:" + String(req.user._id)).emit(
                "notification:read-all",
                {
                    userId: String(req.user._id)
                }
            );
        }

        res.json({
            success: true,
            message: "All notifications marked as read."
        });

    } catch (error) {
        console.error("MARK ALL READ ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to mark notifications as read."
        });
    }
});

module.exports = router;
