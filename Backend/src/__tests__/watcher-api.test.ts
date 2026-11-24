
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import app from "../server.js";
import prisma from "../db.js";

const secret = process.env.JWT_SECRET!;

describe("Watcher API Test", () => {
    const suffix = randomUUID();

    let organisation: any;
    let user: any;
    let room: any;
    let ticket: any;
    let token: string;

    beforeAll(async () => {
        organisation = await prisma.organisation.create({
            data: { name: `Watcher Test Org ${suffix}` }
        });

        user = await prisma.user.create({
            data: {
                name: "Watcher Test User",
                email: `watcher-${suffix}@test.com`,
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
                name: `Watcher Test Room ${suffix}`,
                organisationId: organisation.id
            }
        });

        ticket = await prisma.ticket.create({
            data: {
                title: "Watcher Test Ticket",
                description: "Testing watcher API",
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

    it("should add a watcher to a ticket", async () => {
        const response = await request(app)
            .post(`/api/v1/watchers/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ userId: user.id });

        expect(response.status).toBe(200);
        expect(response.body.watcher.userId).toBe(user.id);
        expect(response.body.watcher.ticketId).toBe(ticket.id);
    });

    it("should not create duplicate watchers", async () => {
        const response = await request(app)
            .post(`/api/v1/watchers/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ userId: user.id });

        expect(response.status).toBe(200);

        const count = await prisma.ticketWatcher.count({
            where: {
                ticketId: ticket.id,
                userId: user.id
            }
        });

        expect(count).toBe(1);
    });

    it("should fetch watchers of a ticket", async () => {
        const response = await request(app)
            .get(`/api/v1/watchers/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.watchers).toHaveLength(1);
        expect(response.body.watchers[0].user.id).toBe(user.id);
    });

    it("should reject a watcher who is not a member", async () => {
        const response = await request(app)
            .post(`/api/v1/watchers/${ticket.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ userId: randomUUID() });

        expect(response.status).toBe(400);
        expect(response.body.message).toContain("Watcher must belong");
    });
});
