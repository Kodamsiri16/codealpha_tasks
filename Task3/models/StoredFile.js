const mongoose = require("mongoose");

const storedFileSchema = new mongoose.Schema(
    {
        originalName: {
            type: String,
            required: true
        },

        mimeType: {
            type: String,
            required: true
        },

        size: {
            type: Number,
            required: true
        },

        data: {
            type: Buffer,
            required: true
        },

        kind: {
            type: String,
            enum: ["profile", "task"],
            required: true
        },

        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        legacyPath: {
            type: String,
            default: null
        }
    },
    {
        timestamps: true
    }
);

storedFileSchema.index({ legacyPath: 1 });

module.exports =
    mongoose.models.StoredFile ||
    mongoose.model("StoredFile", storedFileSchema);