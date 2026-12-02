import express from "express";
import prisma from "../db.js";
import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

// GET ALL ROOMS
router.get("/", async (req: AuthRequest, res) => {
    try {
        const rooms = await prisma.room.findMany({
            where: {
                organisationId: req.organisationId!
            },
            select: {
                id: true,
                name: true
            },
            orderBy: {
                name: "asc"
            }
        });

        return res.status(200).json({
            success: true,
            rooms
        });

    } catch (error) {
        console.error("Get rooms error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch rooms"
        });
    }
});

export default router;