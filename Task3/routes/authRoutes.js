const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const User = require("../models/userModel");
const StoredFile = require("../models/StoredFile");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

// PROFILE IMAGE UPLOAD SETTINGS

const uploadFolder = path.join(__dirname, "../public/uploads");

if (!fs.existsSync(uploadFolder)) {
    fs.mkdirSync(uploadFolder, { recursive: true });
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 3 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith("image/")) {
            cb(null, true);
        } else {
            cb(new Error("Only image files are allowed."));
        }
    }
});

function getUserId(req) {
    return req.user._id || req.user.id;
}

// REMOVE OLD PROFILE PHOTO FROM STORAGE

async function removeStoredProfilePhoto(photoReference) {
    if (!photoReference) return;

    try {
        const storedMatch = photoReference.match(
            /^\/api\/auth\/profile\/photo\/([a-f\d]{24})$/i
        );

        if (storedMatch) {
            await StoredFile.findOneAndDelete({
                _id: storedMatch[1],
                kind: "profile"
            });

            return;
        }

        // Support old local profile photos
        if (photoReference.startsWith("/uploads/")) {
            const fileName = path.basename(photoReference);
            const filePath = path.join(uploadFolder, fileName);

            // Remove migrated legacy copy if one exists
            await StoredFile.findOneAndDelete({
                legacyPath: "/uploads/" + fileName,
                kind: "profile"
            });

            try {
                await fs.promises.unlink(filePath);
            } catch (error) {
                if (error.code !== "ENOENT") {
                    console.error(
                        "OLD PROFILE PHOTO DELETE ERROR:",
                        error
                    );
                }
            }
        }

    } catch (error) {
        console.error(
            "PROFILE PHOTO CLEANUP ERROR:",
            error
        );
    }
}

// REGISTER

router.post("/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please fill all fields."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters."
            });
        }

        const existingUser = await User.findOne({
            email: email.toLowerCase()
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Email already registered."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name,
            email,
            password: hashedPassword
        });

        res.status(201).json({
            success: true,
            message: "Registration successful!",
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Registration failed.",
            error: error.message
        });
    }
});

// LOGIN

router.post("/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please enter email and password."
            });
        }

        const user = await User.findOne({
            email: email.toLowerCase()
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { id: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            success: true,
            message: "Login successful!",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileImage: user.profileImage
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Login failed.",
            error: error.message
        });
    }
});

// GET MY PROFILE

router.get("/profile", protect, async (req, res) => {
    try {
        const user = await User.findById(getUserId(req))
            .select("-password");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.json({
            success: true,
            user
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Unable to load profile."
        });
    }
});

// UPDATE PROFILE NAME

router.put("/profile", protect, async (req, res) => {
    try {
        const { name } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Name cannot be empty."
            });
        }

        const user = await User.findById(getUserId(req));

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        user.name = name.trim();
        await user.save();

        res.json({
            success: true,
            message: "Profile updated successfully!",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profileImage: user.profileImage
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Profile update failed."
        });
    }
});

// GET STORED PROFILE PHOTO
// Profile images were publicly accessible before this migration too.

router.get("/profile/photo/:fileId", async (req, res) => {
    try {
        const { fileId } = req.params;

        if (!/^[a-f\d]{24}$/i.test(fileId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid photo reference."
            });
        }

        const file = await StoredFile.findOne({
            _id: fileId,
            kind: "profile"
        }).select("mimeType size data");

        if (!file) {
            return res.status(404).json({
                success: false,
                message: "Profile photo not found."
            });
        }

        res.set({
            "Content-Type": file.mimeType,
            "Content-Length": String(file.size),
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff"
        });

        return res.send(file.data);

    } catch (error) {
        console.error("PROFILE PHOTO FETCH ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load profile photo."
        });
    }
});

// UPLOAD / CHANGE PROFILE PHOTO

router.post(
    "/profile/photo",
    protect,
    upload.single("profileImage"),
    async (req, res) => {
        let newStoredFile = null;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Please select an image."
                });
            }

            const user = await User.findById(getUserId(req));

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: "User not found."
                });
            }

            const previousProfileImage = user.profileImage;

            newStoredFile = await StoredFile.create({
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: req.file.size,
                data: req.file.buffer,
                kind: "profile",
                uploadedBy: user._id
            });

            user.profileImage =
                "/api/auth/profile/photo/" + newStoredFile._id;

            await user.save();

            // Clean up previous image after saving the new reference.
            await removeStoredProfilePhoto(previousProfileImage);

            res.json({
                success: true,
                message: "Profile photo updated successfully!",
                profileImage: user.profileImage
            });

        } catch (error) {
            if (newStoredFile) {
                await StoredFile.findByIdAndDelete(
                    newStoredFile._id
                ).catch(() => {});
            }

            console.error("PROFILE PHOTO UPLOAD ERROR:", error);

            res.status(500).json({
                success: false,
                message: "Photo upload failed."
            });
        }
    }
);

// REMOVE PROFILE PHOTO

router.delete("/profile/photo", protect, async (req, res) => {
    try {
        const user = await User.findById(getUserId(req));

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const previousProfileImage = user.profileImage;

        user.profileImage = "";
        await user.save();

        await removeStoredProfilePhoto(previousProfileImage);

        res.json({
            success: true,
            message: "Profile photo removed successfully!"
        });

    } catch (error) {
        console.error("PROFILE PHOTO REMOVE ERROR:", error);

        res.status(500).json({
            success: false,
            message: "Unable to remove profile photo."
        });
    }
});

// CHANGE PASSWORD

router.post("/change-password", protect, async (req, res) => {
    try {
        const {
            currentPassword,
            newPassword,
            confirmPassword
        } = req.body;

        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "Please fill all password fields."
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                success: false,
                message: "New password must contain at least 8 characters."
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: "New passwords do not match."
            });
        }

        const user = await User.findById(getUserId(req));

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isMatch = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Current password is incorrect."
            });
        }

        const isSamePassword = await bcrypt.compare(
            newPassword,
            user.password
        );

        if (isSamePassword) {
            return res.status(400).json({
                success: false,
                message: "Please choose a different password."
            });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        res.json({
            success: true,
            message: "Password changed successfully!"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Password change failed.",
            error: error.message
        });
    }
});

module.exports = router;