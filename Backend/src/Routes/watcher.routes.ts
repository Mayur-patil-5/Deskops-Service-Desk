
import express from "express";
import { z } from "zod";
import prisma from "../db.js";
import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

const watcherSchema = z.object({
    userId: z.string().uuid()
});

// Add a watcher to a ticket
router.post("/:ticketId", async (req: AuthRequest, res) => {
    try {
        const ticketId = req.params.ticketId;

        if (typeof ticketId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket ID"
            });
        }

        const result = watcherSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid watcher details"
            });
        }

        const organisationId = req.organisationId!;
        const requesterId = req.user!.userId;
        const userId = result.data.userId;

        const requesterMembership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: requesterId,
                    organisationId
                }
            }
        });

        if (!requesterMembership) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this organisation"
            });
        }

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

        const targetMembership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId,
                    organisationId
                }
            }
        });

        if (!targetMembership) {
            return res.status(400).json({
                success: false,
                message: "Watcher must belong to this organisation"
            });
        }

        const watcher = await prisma.ticketWatcher.upsert({
            where: {
                ticketId_organisationId_userId: {
                    ticketId,
                    organisationId,
                    userId
                }
            },
            update: {},
            create: {
                ticketId,
                organisationId,
                userId
            }
        });

        return res.status(200).json({
            success: true,
            message: "Watcher added successfully",
            watcher
        });

    } catch (error) {
        console.error("Add watcher error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to add watcher"
        });
    }
});

// Get watchers of a ticket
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

        const watchers = await prisma.ticketWatcher.findMany({
            where: {
                ticketId,
                organisationId
            },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true
                    }
                }
            }
        });

        return res.status(200).json({
            success: true,
            watchers
        });

    } catch (error) {
        console.error("Get watchers error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch watchers"
        });
    }
});

export default router;
