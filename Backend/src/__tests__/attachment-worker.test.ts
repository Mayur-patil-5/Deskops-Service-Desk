
import sharp from "sharp";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
    download: vi.fn(),
    upload: vi.fn(),
    update: vi.fn(),
}));

vi.mock("../supabase.js", () => ({
    default: {
        storage: {
            from: vi.fn(() => ({
                download: mocks.download,
                upload: mocks.upload,
            })),
        },
    },
}));

vi.mock("../db.js", () => ({
    default: {
        attachment: {
            update: mocks.update,
        },
    },
}));

import { processAttachment } from "../attachment.worker.js";

describe("Attachment Worker Tests", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    // TEST 1: Generate thumbnail successfully
    it("should generate a thumbnail and mark attachment READY", async () => {
        const imageBuffer = await sharp({
            create: {
                width: 100,
                height: 100,
                channels: 4,
                background: { r: 255, g: 0, b: 0, alpha: 1 },
            },
        })
            .png()
            .toBuffer();

        mocks.download.mockResolvedValue({
            data: new Blob([new Uint8Array(imageBuffer)]),
            error: null,
        });

        mocks.upload.mockResolvedValue({
            data: {},
            error: null,
        });

        mocks.update.mockResolvedValue({});

        const result = await processAttachment({
            s3Key: "org1/ticket1/test.png",
            mimeType: "image/png",
        });

        expect(mocks.download).toHaveBeenCalledWith(
            "org1/ticket1/test.png"
        );

        expect(mocks.upload).toHaveBeenCalled();

        const uploadedThumbnail = mocks.upload.mock.calls[0]?.[1] as Buffer;
        const metadata = await sharp(uploadedThumbnail).metadata();

        expect(metadata.format).toBe("jpeg");
        expect(metadata.width).toBeLessThanOrEqual(300);
        expect(metadata.height).toBeLessThanOrEqual(300);

        expect(mocks.update).toHaveBeenCalledWith({
            where: { s3Key: "org1/ticket1/test.png" },
            data: {
                thumbnailKey: "thumbnails/org1/ticket1/test.png.jpg",
                status: "READY",
            },
        });

        expect(result).toEqual({
            thumbnailKey: "thumbnails/org1/ticket1/test.png.jpg",
        });
    });

    // TEST 2: Reject invalid image
    it("should reject an invalid image file", async () => {
        mocks.download.mockResolvedValue({
            data: new Blob(["this is not an image"]),
            error: null,
        });

        await expect(
            processAttachment({
                s3Key: "org1/ticket1/invalid.png",
                mimeType: "image/png",
            })
        ).rejects.toThrow(
            "Downloaded file type does not match expected MIME type"
        );

        expect(mocks.upload).not.toHaveBeenCalled();
        expect(mocks.update).not.toHaveBeenCalled();
    });
    it("should reject an attachment exceeding maximum file size", async () => {
        const originalMaxSize = process.env.MAX_ATTACHMENT_SIZE_BYTES;

        process.env.MAX_ATTACHMENT_SIZE_BYTES = "10";

        try {
            mocks.download.mockResolvedValue({
                data: new Blob(["this file is larger than 10 bytes"]),
                error: null,
            });

            await expect(
                processAttachment({
                    s3Key: "org1/ticket1/large.png",
                    mimeType: "image/png",
                })
            ).rejects.toThrow(
                "Downloaded attachment exceeds maximum file size"
            );

            expect(mocks.upload).not.toHaveBeenCalled();
            expect(mocks.update).not.toHaveBeenCalled();
        } finally {
            if (originalMaxSize === undefined) {
                delete process.env.MAX_ATTACHMENT_SIZE_BYTES;
            } else {
                process.env.MAX_ATTACHMENT_SIZE_BYTES = originalMaxSize;
            }
        }
    });
    it("should reject when Supabase download fails", async () => {
        mocks.download.mockResolvedValue({
            data: null,
            error: { message: "Storage download failed" },
        });

        await expect(
            processAttachment({
                s3Key: "org1/ticket1/download-fail.png",
                mimeType: "image/png",
            })
        ).rejects.toThrow("Failed to download original image");

        expect(mocks.upload).not.toHaveBeenCalled();
        expect(mocks.update).not.toHaveBeenCalled();
    });
    it("should reject when thumbnail upload fails", async () => {
        const imageBuffer = await sharp({
            create: {
                width: 100,
                height: 100,
                channels: 4,
                background: { r: 255, g: 0, b: 0, alpha: 1 },
            },
        })
            .png()
            .toBuffer();

        mocks.download.mockResolvedValue({
            data: new Blob([new Uint8Array(imageBuffer)]),
            error: null,
        });

        mocks.upload.mockResolvedValue({
            data: null,
            error: { message: "Thumbnail upload failed" },
        });

        await expect(
            processAttachment({
                s3Key: "org1/ticket1/upload-fail.png",
                mimeType: "image/png",
            })
        ).rejects.toThrow("Failed to upload thumbnail");

        expect(mocks.upload).toHaveBeenCalled();
        expect(mocks.update).not.toHaveBeenCalled();
    });
    it("should mark a valid PDF as READY without generating a thumbnail", async () => {
        const pdfBuffer = Buffer.from(
            "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"
        );

        mocks.download.mockResolvedValue({
            data: new Blob([new Uint8Array(pdfBuffer)]),
            error: null,
        });

        mocks.update.mockResolvedValue({});

        const result = await processAttachment({
            s3Key: "org1/ticket1/document.pdf",
            mimeType: "application/pdf",
        });

        expect(mocks.download).toHaveBeenCalledWith(
            "org1/ticket1/document.pdf"
        );

        expect(mocks.upload).not.toHaveBeenCalled();

        expect(mocks.update).toHaveBeenCalledWith({
            where: { s3Key: "org1/ticket1/document.pdf" },
            data: { status: "READY" },
        });

        expect(result).toEqual({
            message: "No thumbnail required",
        });
    });
});
