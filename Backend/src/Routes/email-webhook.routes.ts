import express from "express";
import { z } from "zod";
import { timingSafeEqual } from "crypto";
import prisma from "../db.js";

const router = express.Router();

const inboundEmailSchema = z.object({
    to: z.string().email(),
    from: z.string().email(),
    subject: z.string().min(1),
    text: z.string().min(1),
    messageId: z.string().min(1)
});

const verifyEmailWebhook = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
) => {
    const webhookSecret = process.env.EMAIL_WEBHOOK_SECRET;
    const providedSecret = req.header("x-webhook-secret");

    if (!webhookSecret || !providedSecret) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized webhook request"
        });
    }

    const expectedBuffer = Buffer.from(webhookSecret);
    const providedBuffer = Buffer.from(providedSecret);

    if (
        expectedBuffer.length !== providedBuffer.length ||
        !timingSafeEqual(expectedBuffer, providedBuffer)
    ) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized webhook request"
        });
    }

    next();
};
router.post("/", verifyEmailWebhook, async (req, res) => {
    try {
        const result = inboundEmailSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid email payload"
            });
        }

        const { to, from, subject, text, messageId } = result.data;

        const organisation = await prisma.organisation.findUnique({
            where: {
                inboundEmail: to.toLowerCase()
            }
        });

        if (
            !organisation ||
            !organisation.inboundRoomId ||
            !organisation.inboundServiceUserId
        ) {
            return res.status(404).json({
                success: false,
                message: "Inbound email route not configured"
            });
        }

        const room = await prisma.room.findFirst({
            where: {
                id: organisation.inboundRoomId,
                organisationId: organisation.id
            }
        });

        const membership = await prisma.membership.findUnique({
            where: {
                userId_organisationId: {
                    userId: organisation.inboundServiceUserId,
                    organisationId: organisation.id
                }
            }
        });

        if (!room || !membership) {
            return res.status(400).json({
                success: false,
                message: "Invalid inbound email configuration"
            });
        }
        const existingMessage = await prisma.inboundEmailMessage.findUnique({
            where: {
                messageId
            }
        });

        if (existingMessage) {
            return res.status(200).json({
                success: true,
                message: "Email already processed",
                ticketId: existingMessage.ticketId
            });
        }
        const replyTokenMatch = subject.match(
            /\[DeskOps:([0-9a-f-]{36})\]/i
        );

        const replyToken = replyTokenMatch?.[1];

        const existingTicket = replyToken
            ? await prisma.ticket.findFirst({
                where: {
                    emailReplyToken: replyToken,
                    organisationId: organisation.id
                }
            })
            : null;

        const processed = await prisma.$transaction(async (tx) => {
            let ticket;

            if (existingTicket) {
                ticket = existingTicket;

                await tx.comment.create({
                    data: {
                        content: text,
                        ticketId: ticket.id,
                        organisationId: organisation.id,
                        authorId: organisation.inboundServiceUserId!,
                        isPublic: true
                    }
                });
            } else {
                ticket = await tx.ticket.create({
                    data: {
                        title: subject.replace(/^(re|fw|fwd):\s*/i, "").trim(),
                        description: text,
                        organisationId: organisation.id,
                        roomId: room.id,
                        createdById: organisation.inboundServiceUserId!
                    }
                });
            }

            await tx.inboundEmailMessage.create({
                data: {
                    messageId,
                    organisationId: organisation.id,
                    ticketId: ticket.id
                }
            });

            return ticket;
        });

        return res.status(200).json({
            success: true,
            message: existingTicket
                ? "Email reply added to existing ticket"
                : "New ticket created from email",
            ticketId: processed.id
        });
    } catch (error: any) {
        if (error?.code === "P2002") {
            const existingMessage = await prisma.inboundEmailMessage.findUnique({
                where: { messageId: req.body?.messageId }
            });

            if (existingMessage) {
                return res.status(200).json({
                    success: true,
                    message: "Email already processed",
                    ticketId: existingMessage.ticketId
                });
            }
        }

        console.error("Email webhook error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process incoming email"
        });
    }
});

export default router;