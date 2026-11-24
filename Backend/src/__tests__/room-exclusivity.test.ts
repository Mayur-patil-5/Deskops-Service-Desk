
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import app from "../server.js";
import prisma from "../db.js";

const secret = process.env.JWT_SECRET!;

describe("Room Exclusivity Test", () => {
    const suffix = randomUUID();

    let organisation: any;
    let user: any;
    let token: string;

    // Create a fresh room for each test
    const createRoom = async () => {
        return await prisma.room.create({
            data: {
                name: `Test Room ${randomUUID()}`,
                organisationId: organisation.id
            }
        });
    };

    beforeAll(async () => {
        organisation = await prisma.organisation.create({
            data: {
                name: `Room Test Org ${suffix}`
            }
        });

        user = await prisma.user.create({
            data: {
                name: "Room Test User",
                email: `room-${suffix}@test.com`,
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
        if (organisation) {
            await prisma.ticketEvent.deleteMany({
                where: {
                    organisationId: organisation.id
                }
            });

            await prisma.ticket.deleteMany({
                where: {
                    organisationId: organisation.id
                }
            });

            await prisma.room.deleteMany({
                where: {
                    organisationId: organisation.id
                }
            });

            await prisma.membership.deleteMany({
                where: {
                    organisationId: organisation.id
                }
            });

            if (user) {
                await prisma.user.delete({
                    where: {
                        id: user.id
                    }
                });
            }

            await prisma.organisation.delete({
                where: {
                    id: organisation.id
                }
            });
        }

        await prisma.$disconnect();
    });

    it("should reject a second active ticket in the same room", async () => {
        const room = await createRoom();

        const firstResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "First Room Ticket",
                description: "First active ticket",
                roomId: room.id
            });

        expect(firstResponse.status).toBe(201);

        const secondResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "Second Room Ticket",
                description: "Second active ticket",
                roomId: room.id
            });

        expect(secondResponse.status).toBe(409);
    });

    it("should allow an active ticket in a different room", async () => {
        const room = await createRoom();
        const secondRoom = await createRoom();

        const firstResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "First Different Room Ticket",
                description: "Ticket in first room",
                roomId: room.id
            });

        expect(firstResponse.status).toBe(201);

        const secondResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "Second Different Room Ticket",
                description: "Ticket in another room",
                roomId: secondRoom.id
            });

        expect(secondResponse.status).toBe(201);
    });

    it("should reject a second ticket when the first ticket is IN_PROGRESS", async () => {
        const room = await createRoom();

        const firstResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "In Progress Room Ticket",
                description: "Ticket that will become in progress",
                roomId: room.id
            });

        expect(firstResponse.status).toBe(201);

        const ticketId = firstResponse.body.ticket.id;

        const statusResponse = await request(app)
            .patch(`/api/v1/tickets/${ticketId}/status`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                status: "IN_PROGRESS"
            });

        expect(statusResponse.status).toBe(200);

        const secondResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "Second In Progress Room Ticket",
                description: "This ticket should be rejected",
                roomId: room.id
            });

        expect(secondResponse.status).toBe(409);
    });

    it("should allow a new ticket after the previous ticket is closed", async () => {
        const room = await createRoom();

        const firstResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "Ticket To Be Closed",
                description: "This ticket will be closed",
                roomId: room.id
            });

        expect(firstResponse.status).toBe(201);

        const ticketId = firstResponse.body.ticket.id;

        const inProgressResponse = await request(app)
            .patch(`/api/v1/tickets/${ticketId}/status`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                status: "IN_PROGRESS"
            });

        expect(inProgressResponse.status).toBe(200);

        const resolvedResponse = await request(app)
            .patch(`/api/v1/tickets/${ticketId}/status`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                status: "RESOLVED"
            });

        expect(resolvedResponse.status).toBe(200);

        const closedResponse = await request(app)
            .patch(`/api/v1/tickets/${ticketId}/status`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                status: "CLOSED"
            });

        expect(closedResponse.status).toBe(200);

        const newTicketResponse = await request(app)
            .post("/api/v1/tickets")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "New Ticket After Closure",
                description: "Room should now be available",
                roomId: room.id
            });

        expect(newTicketResponse.status).toBe(201);
    });
});
