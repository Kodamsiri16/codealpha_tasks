const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        required: true
    },
    category: {
        type: String,
        default: "General"
    },
    deadline: {
        type: Date,
        default: null
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    members: [{
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        role: {
            type: String,
            enum: ["Owner", "Manager", "Member"],
            default: "Member"
        }
    }],

    allowManagerToAddMembers: {
        type: Boolean,
        default: false
    },

    allowManagerToEditTasks: {
        type: Boolean,
        default: false
    },

    allowManagerToExtendDeadlines: {
        type: Boolean,
        default: false
    },

    allowManagerToReassignTasks: {
        type: Boolean,
        default: false
    },

    // PROJECT COMPLETION
    status: {
        type: String,
        enum: ["Active", "Completed"],
        default: "Active"
    },

    completedAt: {
        type: Date,
        default: null
    }

}, { timestamps: true });

module.exports = mongoose.model("Project", projectSchema);