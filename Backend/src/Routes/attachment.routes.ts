
import express from "express";
import { z } from "zod";
import { randomUUID } from "crypto";
import { fileTypeFromBuffer } from "file-type";

import prisma from "../db.js";
import supabase from "../supabase.js";
import attachmentQueue from "../attachment.queue.js";

import authMiddleware from "../Middlewares/auth.middleware.js";
import tenantMiddleware from "../Middlewares/tenant.middleware.js";
import type { AuthRequest } from "../Middlewares/auth.middleware.js";

const router = express.Router();

router.use(authMiddleware, tenantMiddleware);

const uploadUrlSchema = z.object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.enum([
        "image/jpeg",
        "image/png",
        "image/webp",
        "application/pdf"
    ]),
    size: z.number().int().positive()
});

const getMaxFileSize = () =>
    Number(process.env.MAX_ATTACHMENT_SIZE_BYTES || 5242880);

/**
 * @openapi
 * /api/v1/attachments/tickets/{ticketId}/attachments/upload-url:
 *   post:
 *     summary: Generate a signed upload URL for a ticket attachment
 *     tags:
 *       - Attachments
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
 *               - fileName
 *               - mimeType
 *               - size
 *             properties:
 *               fileName:
 *                 type: string
 *                 maxLength: 255
 *                 example: invoice.pdf
 *               mimeType:
 *                 type: string
 *                 enum:
 *                   - image/jpeg
 *                   - image/png
 *                   - image/webp
 *                   - application/pdf
 *               size:
 *                 type: integer
 *                 minimum: 1
 *                 example: 102400
 *     responses:
 *       201:
 *         description: Signed upload URL generated successfully
 *       400:
 *         description: Invalid file details or file exceeds size limit
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Ticket not found
 *       500:
 *         description: Could not generate upload URL
 */

// Generate signed upload URL
router.post(
    "/tickets/:ticketId/attachments/upload-url",
    async (req: AuthRequest, res) => {
        try {
            const ticketId = String(req.params.ticketId);

            const result = uploadUrlSchema.safeParse(req.body);

            if (!result.success) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid file details"
                });
            }

            const { fileName, mimeType, size } = result.data;
            const organisationId = req.organisationId!;
            const userId = req.user!.userId;

            if (size > getMaxFileSize()) {
                return res.status(400).json({
                    success: false,
                    message: "File exceeds the 5 MB size limit"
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

            const extension = {
                "image/jpeg": "jpg",
                "image/png": "png",
                "image/webp": "webp",
                "application/pdf": "pdf"
            }[mimeType];

            const storageKey =
                `${organisationId}/${ticketId}/${randomUUID()}.${extension}`;

            const bucket = process.env.SUPABASE_BUCKET;

            if (!bucket) {
                throw new Error("SUPABASE_BUCKET is not configured");
            }

            // Create the database record first.
            const attachment = await prisma.attachment.create({
                data: {
                    ticketId,
                    organisationId,
                    uploadedById: userId,
                    fileName,
                    mimeType,
                    size,
                    s3Key: storageKey,
                    status: "PENDING"
                }
            });

            // Generate the signed upload URL.
            const { data, error } = await supabase.storage
                .from(bucket)
                .createSignedUploadUrl(storageKey);

            if (error || !data) {
                // Remove the database record if URL generation fails.
                await prisma.attachment.delete({
                    where: { id: attachment.id }
                });

                throw new Error("Could not generate upload URL");
            }

            return res.status(201).json({
                success: true,
                attachmentId: attachment.id,
                path: data.path,
                token: data.token,
                signedUrl: data.signedUrl
            });

        } catch (error) {
            console.error("Attachment upload URL error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate upload URL"
            });
        }
    }
);

/**
 * @openapi
 * /api/v1/attachments/attachments/{attachmentId}/complete:
 *   post:
 *     summary: Verify an uploaded file and complete attachment processing
 *     tags:
 *       - Attachments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the attachment
 *     responses:
 *       200:
 *         description: Attachment verified successfully
 *       400:
 *         description: Uploaded file not found, invalid size, or file type mismatch
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Attachment not found
 *       503:
 *         description: Attachment processing is temporarily unavailable
 *       500:
 *         description: Could not complete attachment upload
 */

// Verify uploaded file and complete attachment processing
router.post(
    "/attachments/:attachmentId/complete",
    async (req: AuthRequest, res) => {
        try {
            const attachmentId = String(req.params.attachmentId);
            const organisationId = req.organisationId!;
            const userId = req.user!.userId;

            const attachment = await prisma.attachment.findFirst({
                where: {
                    id: attachmentId,
                    organisationId,
                    uploadedById: userId,
                    status: "PENDING"
                }
            });

            if (!attachment) {
                return res.status(404).json({
                    success: false,
                    message: "Attachment not found"
                });
            }

            const bucket = process.env.SUPABASE_BUCKET;

            if (!bucket) {
                throw new Error("SUPABASE_BUCKET is not configured");
            }

            const { data, error } = await supabase.storage
                .from(bucket)
                .download(attachment.s3Key);

            if (error || !data) {
                return res.status(400).json({
                    success: false,
                    message: "Uploaded file not found"
                });
            }

            const fileBuffer = Buffer.from(
                await data.arrayBuffer()
            );

            const maxSize = getMaxFileSize();

            // Verify actual uploaded file size.
            if (
                fileBuffer.length > maxSize ||
                fileBuffer.length !== attachment.size
            ) {
                return res.status(400).json({
                    success: false,
                    message: "File size is invalid"
                });
            }

            // Verify actual file signature.
            const detectedType = await fileTypeFromBuffer(fileBuffer);

            if (
                !detectedType ||
                detectedType.mime !== attachment.mimeType
            ) {
                return res.status(400).json({
                    success: false,
                    message: "File type does not match"
                });
            }

            // PDFs do not require thumbnail generation.
            if (attachment.mimeType === "application/pdf") {
                await prisma.attachment.update({
                    where: { id: attachment.id },
                    data: { status: "READY" }
                });
            } else {
                if (!attachmentQueue) {
                    return res.status(503).json({
                        success: false,
                        message: "Attachment processing is temporarily unavailable"
                    });
                }

                // Mark as PROCESSING before adding the job.
                await prisma.attachment.update({
                    where: { id: attachment.id },
                    data: { status: "PROCESSING" }
                });

                try {
                    await attachmentQueue.add("generate-thumbnail", {
                        s3Key: attachment.s3Key,
                        mimeType: detectedType.mime
                    });
                } catch (queueError) {
                    // Roll back status if the job cannot be queued.
                    await prisma.attachment.update({
                        where: { id: attachment.id },
                        data: { status: "PENDING" }
                    });

                    throw queueError;
                }
            }

            return res.status(200).json({
                success: true,
                message: "Attachment verified successfully"
            });

        } catch (error) {
            console.error("Attachment completion error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not complete attachment upload"
            });
        }
    }
);

/**
 * @openapi
 * /api/v1/attachments/attachments/{attachmentId}/download-url:
 *   get:
 *     summary: Generate a signed download URL for a ready attachment
 *     tags:
 *       - Attachments
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: attachmentId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the attachment
 *     responses:
 *       200:
 *         description: Signed download URL generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 downloadUrl:
 *                   type: string
 *                   format: uri
 *                 thumbnailUrl:
 *                   type: string
 *                   format: uri
 *                   nullable: true
 *                 expiresIn:
 *                   type: integer
 *                   example: 60
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Attachment not found or not ready
 *       500:
 *         description: Could not generate download URL
 */

// Generate signed download URL for a READY attachment
router.get(
    "/attachments/:attachmentId/download-url",
    async (req: AuthRequest, res) => {
        try {
            const attachmentId = String(req.params.attachmentId);
            const organisationId = req.organisationId!;

            const attachment = await prisma.attachment.findFirst({
                where: {
                    id: attachmentId,
                    organisationId,
                    status: "READY"
                }
            });

            if (!attachment) {
                return res.status(404).json({
                    success: false,
                    message: "Attachment not found"
                });
            }

            const bucket = process.env.SUPABASE_BUCKET;

            if (!bucket) {
                throw new Error("SUPABASE_BUCKET is not configured");
            }

            const { data, error } = await supabase.storage
                .from(bucket)
                .createSignedUrl(attachment.s3Key, 60);

            if (error || !data) {
                throw new Error("Could not generate download URL");
            }

            let thumbnailUrl: string | null = null;

            if (attachment.thumbnailKey) {
                const thumbnail = await supabase.storage
                    .from(bucket)
                    .createSignedUrl(attachment.thumbnailKey, 60);

                if (!thumbnail.error && thumbnail.data) {
                    thumbnailUrl = thumbnail.data.signedUrl;
                }
            }

            return res.status(200).json({
                success: true,
                downloadUrl: data.signedUrl,
                thumbnailUrl,
                expiresIn: 60
            });

        } catch (error) {
            console.error("Attachment download URL error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not generate download URL"
            });
        }
    }
);

export default router;
