import express from "express";
import prisma from "../db.js";
import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

/**
 * @openapi
 * /api/v1/rooms:
 *   get:
 *     summary: Get all rooms in the current organisation
 *     tags:
 *       - Rooms
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Rooms fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 rooms:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         format: uuid
 *                       name:
 *                         type: string
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Failed to fetch rooms
 */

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