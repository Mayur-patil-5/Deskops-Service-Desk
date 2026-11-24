
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import app from "../server.js";
import prisma from "../db.js";

const secret = process.env.JWT_SECRET!;

describe("Comment API Test", () => {
    const suffix = randomUUID();

    let organisation: any;
    let user: any;
    let room: any;
    let ticket: any;
    let token: string;

    beforeAll(async () => {
        organisation = await prisma.organisation.create({
            data: { name: `Comment Test Org ${suffix}` }
        });

        user = await prisma.user.create({
            data: {
                name: "Comment Test User",
                email: `comment-${suffix}@test.com`,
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
                name: `Comment Test Room ${suffix}`,
                organisationId: organisation.id
            }
        });

        ticket = await prisma.ticket.create({
            data: {
                title: "Comment Test Ticket",
                description: "Testing comment API",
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

    afterAll(async () => {
        if (ticket) {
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

    it("should create a comment for a ticket", async () => {
        const response = await request(app)
            .post(`/api/v1/comments/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ content: "This is a test comment" });

        expect(response.status).toBe(201);
        expect(response.body.comment.content).toBe("This is a test comment");
        expect(response.body.comment.ticketId).toBe(ticket.id);
        expect(response.body.comment.authorId).toBe(user.id);
    });

    it("should fetch comments for a ticket", async () => {
        const response = await request(app)
            .get(`/api/v1/comments/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.comments.length).toBeGreaterThan(0);
        expect(response.body.comments[0].content).toBe("This is a test comment");
    });

    it("should reject an empty comment", async () => {
        const response = await request(app)
            .post(`/api/v1/comments/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ content: "" });

        expect(response.status).toBe(400);
    });

    it("should reject access to a non-existent ticket", async () => {
        const response = await request(app)
            .get(`/api/v1/comments/${randomUUID()}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(404);
    });
});
