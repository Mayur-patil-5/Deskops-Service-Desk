
import {
    describe,
    it,
    expect,
    beforeAll,
    afterAll,
    vi
} from "vitest";

import request from "supertest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

import app from "../server.js";
import prisma from "../db.js";

// Mock external services
const mocks = vi.hoisted(() => ({
    createSignedUrl: vi.fn(),
    createSignedUploadUrl: vi.fn(),
    download: vi.fn(),
    add: vi.fn()
}));

vi.mock("../supabase.js", () => ({
    default: {
        storage: {
            from: vi.fn(() => ({
                createSignedUrl: mocks.createSignedUrl,
                createSignedUploadUrl: mocks.createSignedUploadUrl,
                download: mocks.download
            }))
        }
    }
}));

vi.mock("../attachment.queue.js", () => ({
    default: {
        add: mocks.add
    }
}));

const secret = process.env.JWT_SECRET!;

describe("Attachment API Tests", () => {
    const suffix = randomUUID();

    let organisation: any;
    let user: any;
    let room: any;
    let ticket: any;
    let token: string;

    // Create test database records
    beforeAll(async () => {
        organisation = await prisma.organisation.create({
            data: {
                name: `Attachment Test Org ${suffix}`
            }
        });

        user = await prisma.user.create({
            data: {
                name: "Attachment Test User",
                email: `attachment-${suffix}@test.com`,
                passwordHash: "test-password"
            }
        });

        await prisma.membership.create({
            data: {
                userId: user.id,
                organisationId: organisation.id,
                role: "ADMIN"
            }
        });

        room = await prisma.room.create({
            data: {
                name: `Attachment Test Room ${suffix}`,
                organisationId: organisation.id
            }
        });

        ticket = await prisma.ticket.create({
            data: {
                title: "Attachment Test Ticket",
                description: "Testing attachment API",
                organisationId: organisation.id,
                roomId: room.id,
                createdById: user.id
            }
        });

        token = jwt.sign(
            {
                userId: user.id,
                organisationId: organisation.id,
                role: "ADMIN"
            },
            secret
        );
    });

    // Clean up test database records
    afterAll(async () => {
        if (ticket) {
            await prisma.attachment.deleteMany({
                where: { ticketId: ticket.id }
            });

            await prisma.ticketWatcher.deleteMany({
                where: { ticketId: ticket.id }
            });

            await prisma.comment.deleteMany({
                where: { ticketId: ticket.id }
            });

            await prisma.ticketEvent.deleteMany({
                where: { ticketId: ticket.id }
            });

            await prisma.ticket.deleteMany({
                where: { id: ticket.id }
            });
        }

        if (room) {
            await prisma.room.deleteMany({
                where: { id: room.id }
            });
        }

        if (user) {
            await prisma.membership.deleteMany({
                where: { userId: user.id }
            });

            await prisma.user.deleteMany({
                where: { id: user.id }
            });
        }

        if (organisation) {
            await prisma.organisation.deleteMany({
                where: { id: organisation.id }
            });
        }

        await prisma.$disconnect();
    });

    // Test 1: Reject files larger than 5 MB
    it("should reject files larger than 5 MB", async () => {
        const response = await request(app)
            .post(
                `/api/v1/tickets/${ticket.id}/attachments/upload-url`
            )
            .set("Authorization", `Bearer ${token}`)
            .send({
                fileName: "large-image.jpg",
                mimeType: "image/jpeg",
                size: 5242881
            });

        expect(response.status).toBe(400);
        expect(response.body.message).toContain("5 MB");
    });
    it("should reject files with spoofed MIME types", async () => {
        // Create an attachment claiming to be a JPEG.
        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "fake-image.jpg",
                mimeType: "image/jpeg",
                size: 12,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.jpg`,
                status: "PENDING"
            }
        });

        // Simulate downloading content that is not a JPEG.
        mocks.download.mockResolvedValueOnce({
            data: new Blob(["not-an-image"]),
            error: null
        });

        const response = await request(app)
            .post(`/api/v1/attachments/${attachment.id}/complete`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("File type does not match");
    });
    it("should reject uploads for another organisation's ticket", async () => {
        const otherOrganisation = await prisma.organisation.create({
            data: {
                name: `Other Attachment Org ${randomUUID()}`
            }
        });

        const otherUser = await prisma.user.create({
            data: {
                name: "Other Test User",
                email: `other-${randomUUID()}@test.com`,
                passwordHash: "test-password"
            }
        });

        await prisma.membership.create({
            data: {
                userId: otherUser.id,
                organisationId: otherOrganisation.id,
                role: "ADMIN"
            }
        });

        const otherRoom = await prisma.room.create({
            data: {
                name: `Other Room ${randomUUID()}`,
                organisationId: otherOrganisation.id
            }
        });

        const otherTicket = await prisma.ticket.create({
            data: {
                title: "Other Organisation Ticket",
                description: "Cross-tenant attachment test",
                organisationId: otherOrganisation.id,
                roomId: otherRoom.id,
                createdById: otherUser.id
            }
        });

        try {
            const response = await request(app)
                .post(`/api/v1/tickets/${otherTicket.id}/attachments/upload-url`)
                .set("Authorization", `Bearer ${token}`)
                .send({
                    fileName: "test.jpg",
                    mimeType: "image/jpeg",
                    size: 100
                });

            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Ticket not found");
        } finally {
            await prisma.ticket.deleteMany({
                where: { id: otherTicket.id }
            });
            await prisma.room.deleteMany({
                where: { id: otherRoom.id }
            });
            await prisma.membership.deleteMany({
                where: { organisationId: otherOrganisation.id }
            });
            await prisma.user.deleteMany({
                where: { id: otherUser.id }
            });
            await prisma.organisation.deleteMany({
                where: { id: otherOrganisation.id }
            });
        }
    });
    it("should reject completion when uploaded file is missing", async () => {
        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "missing.pdf",
                mimeType: "application/pdf",
                size: 100,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.pdf`,
                status: "PENDING"
            }
        });

        mocks.download.mockResolvedValueOnce({
            data: null,
            error: { message: "Object not found" }
        });

        const response = await request(app)
            .post(`/api/v1/attachments/${attachment.id}/complete`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Uploaded file not found");
    });
    it("should mark a valid PDF attachment as READY", async () => {
        const pdfBuffer = Buffer.from(
            "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
        );

        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "valid-document.pdf",
                mimeType: "application/pdf",
                size: pdfBuffer.length,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.pdf`,
                status: "PENDING"
            }
        });

        mocks.download.mockResolvedValueOnce({
            data: new Blob([pdfBuffer]),
            error: null
        });

        const response = await request(app)
            .post(`/api/v1/attachments/${attachment.id}/complete`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);

        const updatedAttachment = await prisma.attachment.findUnique({
            where: { id: attachment.id }
        });

        expect(updatedAttachment?.status).toBe("READY");
        expect(mocks.add).not.toHaveBeenCalled();
    });
    it("should queue valid images for thumbnail generation", async () => {
        // Minimal valid 1x1 PNG image
        const pngBuffer = Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=",
            "base64"
        );

        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "valid-image.png",
                mimeType: "image/png",
                size: pngBuffer.length,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.png`,
                status: "PENDING"
            }
        });

        mocks.download.mockResolvedValueOnce({
            data: new Blob([pngBuffer]),
            error: null
        });

        mocks.add.mockResolvedValueOnce({ id: "test-job-1" });

        const response = await request(app)
            .post(`/api/v1/attachments/${attachment.id}/complete`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);

        expect(mocks.add).toHaveBeenCalledWith(
            "generate-thumbnail",
            {
                s3Key: attachment.s3Key,
                mimeType: "image/png"
            }
        );

        const updatedAttachment = await prisma.attachment.findUnique({
            where: { id: attachment.id }
        });

        expect(updatedAttachment?.status).toBe("PROCESSING");
    });

    // TEST 7: Generate signed download URL for READY attachment
    it("should generate a signed download URL for a READY attachment", async () => {
        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "ready-document.pdf",
                mimeType: "application/pdf",
                size: 100,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.pdf`,
                status: "READY"
            }
        });

        mocks.createSignedUrl.mockResolvedValueOnce({
            data: { signedUrl: "https://example.com/signed-file" },
            error: null
        });

        const response = await request(app)
            .get(`/api/v1/attachments/${attachment.id}/download-url`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.downloadUrl).toBe(
            "https://example.com/signed-file"
        );
        expect(response.body.expiresIn).toBe(60);

        expect(mocks.createSignedUrl).toHaveBeenCalledWith(
            attachment.s3Key,
            60
        );
    });

    // TEST 8: Reject cross-organisation download
    it("should reject downloading another organisation's attachment", async () => {
        const otherOrganisation = await prisma.organisation.create({
            data: {
                name: `Download Test Org ${randomUUID()}`
            }
        });

        const otherRoom = await prisma.room.create({
            data: {
                name: `Download Test Room ${randomUUID()}`,
                organisationId: otherOrganisation.id
            }
        });

        const otherTicket = await prisma.ticket.create({
            data: {
                title: "Other Organisation Ticket",
                description: "Cross-tenant download test",
                organisationId: otherOrganisation.id,
                roomId: otherRoom.id,
                createdById: user.id
            }
        });

        const attachment = await prisma.attachment.create({
            data: {
                ticketId: otherTicket.id,
                organisationId: otherOrganisation.id,
                uploadedById: user.id,
                fileName: "private.pdf",
                mimeType: "application/pdf",
                size: 100,
                s3Key: `${otherOrganisation.id}/${otherTicket.id}/${randomUUID()}.pdf`,
                status: "READY"
            }
        });

        try {
            const response = await request(app)
                .get(`/api/v1/attachments/${attachment.id}/download-url`)
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(404);
            expect(mocks.createSignedUrl).not.toHaveBeenCalled();
        } finally {
            await prisma.attachment.deleteMany({
                where: { id: attachment.id }
            });
            await prisma.ticket.deleteMany({
                where: { id: otherTicket.id }
            });
            await prisma.room.deleteMany({
                where: { id: otherRoom.id }
            });
            await prisma.organisation.deleteMany({
                where: { id: otherOrganisation.id }
            });
        }
    });

    // TEST 9: Reject attachment that is not READY
    it("should reject downloading a PENDING attachment", async () => {
        const attachment = await prisma.attachment.create({
            data: {
                ticketId: ticket.id,
                organisationId: organisation.id,
                uploadedById: user.id,
                fileName: "pending-document.pdf",
                mimeType: "application/pdf",
                size: 100,
                s3Key: `${organisation.id}/${ticket.id}/${randomUUID()}.pdf`,
                status: "PENDING"
            }
        });

        const response = await request(app)
            .get(`/api/v1/attachments/${attachment.id}/download-url`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("Attachment not found");
        expect(mocks.createSignedUrl).not.toHaveBeenCalled();
    });

});
