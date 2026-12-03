
import express from "express";
import { z } from "zod";
import prisma from "../db.js";
import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

// -------------------- VALIDATION SCHEMAS --------------------

const createTicketSchema = z.object({
    title: z.string().min(3),
    description: z.string().min(5),
    roomId: z.string().uuid()
});

const updateStatusSchema = z.object({
    status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"])
});

const mergeTicketSchema = z.object({
    targetTicketId: z.string().uuid()
});

// -------------------- ALLOWED STATUS TRANSITIONS --------------------

const allowedTransitions: Record<string, string[]> = {
    OPEN: ["IN_PROGRESS"],
    IN_PROGRESS: ["RESOLVED"],
    RESOLVED: ["CLOSED"],
    CLOSED: []
};


/**
 * @openapi
 * /api/v1/tickets:
 *   post:
 *     summary: Create a new ticket
 *     tags:
 *       - Tickets
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - description
 *               - roomId
 *             properties:
 *               title:
 *                 type: string
 *                 example: AC not working
 *               description:
 *                 type: string
 *                 example: AC stopped working in room 101
 *               roomId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       201:
 *         description: Ticket created successfully
 *       400:
 *         description: Invalid ticket details
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Organisation membership required
 *       404:
 *         description: Room not found
 *       409:
 *         description: Room already has an active ticket
 *       500:
 *         description: Failed to create ticket
 */
// -------------------- CREATE TICKET --------------------

router.post("/", async (req: AuthRequest, res) => {
    try {
        const result = createTicketSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket details"
            });
        }

        const { title, description, roomId } = result.data;
        const organisationId = req.organisationId!;

        const membership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: req.user!.userId,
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

        const room = await prisma.room.findFirst({
            where: {
                id: roomId,
                organisationId
            }
        });

        if (!room) {
            return res.status(404).json({
                success: false,
                message: "Room not found"
            });
        }

        const ticket = await prisma.ticket.create({
            data: {
                title,
                description,
                roomId,
                organisationId,
                createdById: req.user!.userId
            }
        });

        return res.status(201).json({
            success: true,
            message: "Ticket created successfully",
            ticket
        });

    } catch (error: any) {
        console.error("Create ticket error:", error);

        // Handle duplicate active ticket in the same room
        if (error.code === "P2002") {
            return res.status(409).json({
                success: false,
                message: "This room already has an active ticket"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create ticket"
        });
    }
});

// -------------------- UPDATE TICKET STATUS --------------------
/**
 * @openapi
 * /api/v1/tickets/{ticketId}/status:
 *   patch:
 *     summary: Update ticket status
 *     tags:
 *       - Tickets
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [OPEN, IN_PROGRESS, RESOLVED, CLOSED]
 *                 example: IN_PROGRESS
 *     responses:
 *       200:
 *         description: Ticket status updated
 *       400:
 *         description: Invalid status or transition
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Organisation membership required
 *       404:
 *         description: Ticket not found
 *       409:
 *         description: Concurrent status conflict
 *       500:
 *         description: Failed to update ticket
 */
router.patch("/:ticketId/status", async (req: AuthRequest, res) => {
    try {
        const ticketId = req.params.ticketId;

        if (typeof ticketId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket ID"
            });
        }

        const result = updateStatusSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid ticket status"
            });
        }

        const newStatus = result.data.status;
        const organisationId = req.organisationId!;
        const actorId = req.user!.userId;

        const membership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: actorId,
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

        const currentStatus = ticket.status;

        if (!allowedTransitions[currentStatus]?.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status transition: ${currentStatus} to ${newStatus}`
            });
        }

        const updatedTicket = await prisma.$transaction(async (tx) => {

            // Update only if the status has not changed meanwhile
            const updated = await tx.ticket.updateMany({
                where: {
                    id: ticketId,
                    organisationId,
                    status: currentStatus
                },
                data: {
                    status: newStatus
                }
            });

            if (updated.count !== 1) {
                throw new Error("STATUS_CONFLICT");
            }

            // Store status transition history
            await tx.ticketEvent.create({
                data: {
                    ticketId,
                    organisationId,
                    fromStatus: currentStatus,
                    toStatus: newStatus,
                    actorId
                }
            });

            return tx.ticket.findFirst({
                where: {
                    id: ticketId,
                    organisationId
                }
            });
        });

        return res.status(200).json({
            success: true,
            message: "Ticket status updated successfully",
            ticket: updatedTicket
        });

    } catch (error) {

        if (error instanceof Error && error.message === "STATUS_CONFLICT") {
            return res.status(409).json({
                success: false,
                message: "Ticket status was already changed. Please refresh."
            });
        }

        console.error("Update ticket status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update ticket status"
        });
    }
});

// -------------------- MERGE DUPLICATE TICKET --------------------
/**
 * @openapi
 * /api/v1/tickets/{ticketId}/merge:
 *   post:
 *     summary: Merge a duplicate ticket into another ticket
 *     tags:
 *       - Tickets
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         description: ID of the duplicate ticket
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - targetTicketId
 *             properties:
 *               targetTicketId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       200:
 *         description: Duplicate ticket merged successfully
 *       400:
 *         description: Invalid merge request
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Organisation membership required
 *       404:
 *         description: One or both tickets not found
 *       409:
 *         description: Ticket already merged or concurrent conflict
 *       500:
 *         description: Failed to merge tickets
 */
router.post("/:ticketId/merge", async (req: AuthRequest, res) => {
    try {
        const duplicateTicketId = req.params.ticketId;

        if (typeof duplicateTicketId !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid duplicate ticket ID"
            });
        }

        const result = mergeTicketSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Valid target ticket ID is required"
            });
        }

        const { targetTicketId } = result.data;
        const organisationId = req.organisationId!;
        const actorId = req.user!.userId;

        if (duplicateTicketId === targetTicketId) {
            return res.status(400).json({
                success: false,
                message: "A ticket cannot be merged into itself"
            });
        }

        const membership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: actorId,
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

        const [duplicateTicket, targetTicket] = await Promise.all([
            prisma.ticket.findFirst({
                where: {
                    id: duplicateTicketId,
                    organisationId
                }
            }),
            prisma.ticket.findFirst({
                where: {
                    id: targetTicketId,
                    organisationId
                }
            })
        ]);

        if (!duplicateTicket || !targetTicket) {
            return res.status(404).json({
                success: false,
                message: "One or both tickets were not found"
            });
        }

        const mergeResult = await prisma.$transaction(async (tx) => {

            // Prevent merging the same duplicate ticket again
            const existingMerge = await tx.ticketMerge.findUnique({
                where: {
                    duplicateTicketId
                }
            });

            if (existingMerge) {
                throw new Error("TICKET_ALREADY_MERGED");
            }

            // Close the duplicate ticket first
            const updated = await tx.ticket.updateMany({
                where: {
                    id: duplicateTicketId,
                    organisationId,
                    status: duplicateTicket.status
                },
                data: {
                    status: "CLOSED"
                }
            });

            if (updated.count !== 1) {
                throw new Error("MERGE_CONFLICT");
            }

            // Record the merge-related status change
            if (duplicateTicket.status !== "CLOSED") {
                await tx.ticketEvent.create({
                    data: {
                        ticketId: duplicateTicketId,
                        organisationId,
                        fromStatus: duplicateTicket.status,
                        toStatus: "CLOSED",
                        actorId
                    }
                });
            }

            // Transfer comments to the original ticket
            await tx.comment.updateMany({
                where: {
                    ticketId: duplicateTicketId,
                    organisationId
                },
                data: {
                    ticketId: targetTicketId
                }
            });

            // Get watchers of the duplicate ticket
            const duplicateWatchers = await tx.ticketWatcher.findMany({
                where: {
                    ticketId: duplicateTicketId,
                    organisationId
                }
            });

            // Transfer watchers without creating duplicates
            await tx.ticketWatcher.createMany({
                data: duplicateWatchers.map((watcher) => ({
                    ticketId: targetTicketId,
                    organisationId,
                    userId: watcher.userId
                })),
                skipDuplicates: true
            });

            // Remove old watcher records
            await tx.ticketWatcher.deleteMany({
                where: {
                    ticketId: duplicateTicketId,
                    organisationId
                }
            });

            // Create merge audit record
            const mergeRecord = await tx.ticketMerge.create({
                data: {
                    duplicateTicketId,
                    targetTicketId,
                    organisationId,
                    actorId
                }
            });

            return mergeRecord;
        });
        return res.status(200).json({
            success: true,
            message: "Duplicate ticket merged successfully",
            merge: mergeResult
        });

    } catch (error) {

        if (error instanceof Error && error.message === "TICKET_ALREADY_MERGED") {
            return res.status(409).json({
                success: false,
                message: "This ticket has already been merged"
            });
        }

        if (error instanceof Error && error.message === "MERGE_CONFLICT") {
            return res.status(409).json({
                success: false,
                message: "Ticket was modified concurrently. Please refresh."
            });
        }

        console.error("Merge ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to merge tickets"
        });
    }
});
// -------------------- GET ALL TICKETS --------------------
// -------------------- GET ALL TICKETS --------------------
/**
 * @openapi
 * /api/v1/tickets:
 *   get:
 *     summary: Get all tickets for the current organisation
 *     tags:
 *       - Tickets
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tickets retrieved successfully
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Failed to fetch tickets
 */
router.get("/", async (req: AuthRequest, res) => {
    try {
        const tickets = await prisma.ticket.findMany({
            where: {
                organisationId: req.organisationId!
            },
            include: {
                room: {
                    select: {
                        id: true,
                        name: true
                    }
                }
            },
            orderBy: {
                createdAt: "desc"
            }
        });

        return res.status(200).json({
            success: true,
            tickets
        });

    } catch (error) {
        console.error("Get tickets error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch tickets"
        });
    }
});

// -------------------- GET ONE TICKET --------------------
/**
 * @openapi
 * /api/v1/tickets/{ticketId}:
 *   get:
 *     summary: Get a single ticket with its event history
 *     tags:
 *       - Tickets
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Ticket retrieved successfully
 *       400:
 *         description: Invalid ticket ID
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Ticket not found
 *       500:
 *         description: Failed to fetch ticket
 */
router.get("/:ticketId", async (req: AuthRequest, res) => {
    const ticketId = req.params.ticketId;

    if (typeof ticketId !== "string") {
        return res.status(400).json({
            success: false,
            message: "Invalid ticket ID"
        });
    }

    try {
        const ticket = await prisma.ticket.findFirst({
            where: {
                id: ticketId,
                organisationId: req.organisationId!
            },
            include: {
                events: {
                    orderBy: {
                        createdAt: "asc"
                    }
                }
            }
        });
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Ticket not found"
            });
        }

        return res.status(200).json({
            success: true,
            ticket
        });

    } catch (error) {
        console.error("Get ticket error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch ticket"
        });
    }
});

export default router;
