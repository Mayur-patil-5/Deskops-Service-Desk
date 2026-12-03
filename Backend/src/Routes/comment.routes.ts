
import express from "express";
import { z } from "zod";
import prisma from "../db.js";
import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

const createCommentSchema = z.object({
    content: z.string().trim().min(1).max(5000)
});


/**
 * @openapi
 * /api/v1/comments/{ticketId}:
 *   post:
 *     summary: Add a comment to a ticket
 *     tags:
 *       - Comments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the ticket
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *             properties:
 *               content:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 5000
 *                 example: The technician has been notified.
 *     responses:
 *       201:
 *         description: Comment added successfully
 *       400:
 *         description: Invalid ticket ID or comment content
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: User is not a member of this organisation
 *       404:
 *         description: Ticket not found
 *       500:
 *         description: Failed to add comment
 */


// Add comment to a ticket
router.post("/:ticketId", async (req: AuthRequest, res) => {
    try {
        const ticketId = req.params.ticketId;

        if (typeof ticketId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket ID"
            });
        }

        const result = createCommentSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Comment content is required"
            });
        }

        const organisationId = req.organisationId!;
        const authorId = req.user!.userId;

        const membership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: authorId,
                    organisationId
                }
            }
        });

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this organisation"
            });
        }

        const ticket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organisationId
            }
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found"
            });
        }

        const comment = await prisma.comment.create({
            data: {
                content: result.data.content,
                ticketId,
                organisationId,
                authorId
            }
        });

        return res.status(201).json({
            success: true,
            message: "Comment added successfully",
            comment
        });

    } catch (error) {
        console.error("Create comment error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to add comment"
        });
    }
});

/**
 * @openapi
 * /api/v1/comments/{ticketId}:
 *   get:
 *     summary: Get all comments for a ticket
 *     tags:
 *       - Comments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the ticket
 *     responses:
 *       200:
 *         description: Comments fetched successfully
 *       400:
 *         description: Invalid ticket ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Ticket not found
 *       500:
 *         description: Failed to fetch comments
 */

// Get comments for a ticket
router.get("/:ticketId", async (req: AuthRequest, res) => {
    try {
        const ticketId = req.params.ticketId;

        if (typeof ticketId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket ID"
            });
        }

        const organisationId = req.organisationId!;

        const ticket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organisationId
            },
            select: {
                id: true
            }
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found"
            });
        }

        const comments = await prisma.comment.findMany({
            where: {
                ticketId,
                organisationId
            },
            orderBy: {
                createdAt: "asc"
            }
        });

        return res.status(200).json({
            success: true,
            comments
        });

    } catch (error) {
        console.error("Get comments error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch comments"
        });
    }
});

export default router;
