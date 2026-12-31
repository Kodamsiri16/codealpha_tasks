const mongoose = require("mongoose");

const deadlineReasonSchema = new mongoose.Schema({
    reason: {
        type: String,
        required: true
    },
    submittedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    submittedAt: {
        type: Date,
        default: Date.now
    },
    reviewStatus: {
        type: String,
        enum: ["Pending", "Approved", "Rejected"],
        default: "Pending"
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null
    },
    reviewMessage: {
        type: String,
        default: ""
    },
    reviewedAt: {
        type: Date,
        default: null
    }
});

const taskSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    titleKey: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ""
    },
    project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Project",
        required: true
    },
    assignedTo: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    assignedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    dueDate: {
        type: Date,
        default: null
    },
    priority: {
        type: String,
        enum: ["Low", "Medium", "High"],
        default: "Medium"
    },
    status: {
        type: String,
        enum: ["To Do", "In Progress", "Completed", "Overdue"],
        default: "To Do"
    },

    deadlineReasons: [deadlineReasonSchema],

    deadlineHistory: [{
        oldDeadline: Date,
        newDeadline: Date,
        changedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        changedAt: {
            type: Date,
            default: Date.now
        }
    }],

    attachments: [{
        originalName: { type: String, required: true },
        fileName: { type: String, required: true },
        mimeType: { type: String, default: "application/octet-stream" },
        size: { type: Number, default: 0 },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        uploadedAt: { type: Date, default: Date.now }
    }],

    reassignmentHistory: [{
        previousMember: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        newMember: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        changedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        changedAt: {
            type: Date,
            default: Date.now
        },
        reason: String
    }]

}, { timestamps: true });

taskSchema.index(
    { project: 1, assignedTo: 1, titleKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            titleKey: { $type: "string" }
        }
    }
);

module.exports = mongoose.model("Task", taskSchema);