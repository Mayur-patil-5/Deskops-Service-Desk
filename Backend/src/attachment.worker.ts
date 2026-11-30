
import { fileTypeFromBuffer } from "file-type";
import { Worker } from "bullmq";
import sharp from "sharp";
import prisma from "./db.js";
import redisConnection from "./redis.js";
import supabase from "./supabase.js";

const bucket = process.env.SUPABASE_BUCKET;

export async function processAttachment(
    jobData: {
        s3Key: string;
        mimeType: string;
    }
) {
    const { s3Key, mimeType } = jobData;

    if (!bucket) {
        throw new Error("SUPABASE_BUCKET is not configured");
    }

    const { data, error } = await supabase.storage
        .from(bucket)
        .download(s3Key);

    if (error || !data) {
        throw new Error("Failed to download original image");
    }

    const imageBuffer = Buffer.from(await data.arrayBuffer());

    const maxSize = Number(
        process.env.MAX_ATTACHMENT_SIZE_BYTES || 5242880
    );

    if (imageBuffer.length > maxSize) {
        throw new Error("Downloaded attachment exceeds maximum file size");
    }

    const detectedType = await fileTypeFromBuffer(imageBuffer);

    if (!detectedType || detectedType.mime !== mimeType) {
        throw new Error("Downloaded file type does not match expected MIME type");
    }

    if (!mimeType.startsWith("image/")) {
        await prisma.attachment.update({
            where: { s3Key },
            data: { status: "READY" },
        });

        return { message: "No thumbnail required" };
    }

    const thumbnailBuffer = await sharp(imageBuffer)
        .resize(300, 300, {
            fit: "inside",
            withoutEnlargement: true,
        })
        .jpeg({ quality: 75 })
        .toBuffer();

    const thumbnailKey = `thumbnails/${s3Key}.jpg`;

    const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(thumbnailKey, thumbnailBuffer, {
            contentType: "image/jpeg",
            upsert: true,
        });

    if (uploadError) {
        throw new Error("Failed to upload thumbnail");
    }

    await prisma.attachment.update({
        where: { s3Key },
        data: {
            thumbnailKey,
            status: "READY",
        },
    });

    return { thumbnailKey };
}

let attachmentWorker: Worker | null = null;

if (redisConnection) {
    if (!bucket) {
        throw new Error("SUPABASE_BUCKET is not configured");
    }

    attachmentWorker = new Worker(
        "attachment-processing",
        async (job) => {
            return processAttachment(
                job.data as {
                    s3Key: string;
                    mimeType: string;
                }
            );
        },
        {
            connection: redisConnection,
            concurrency: 2,
        }
    );

    attachmentWorker.on("failed", async (job, error) => {
        console.error(`Attachment job ${job?.id} failed:`, error.message);

        // Mark FAILED only after all retry attempts are exhausted.
        if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
            try {
                const { s3Key } = job.data as { s3Key: string };

                await prisma.attachment.update({
                    where: { s3Key },
                    data: { status: "FAILED" },
                });

                console.log(`Attachment ${s3Key} marked as FAILED`);
            } catch (updateError) {
                console.error("Could not update attachment status:", updateError);
            }
        }
    });
}

export default attachmentWorker;
