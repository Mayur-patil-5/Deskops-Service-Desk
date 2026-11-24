
import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import app from "../server.js";
import prisma from "../db.js";

const secret = process.env.JWT_SECRET!;

describe("Ticket Merge API Test", () => {
    const suffix = randomUUID();

    let organisation: any;
    let user: any;
    let watcherUser: any;
    let originalRoom: any;
    let duplicateRoom: any;
    let originalTicket: any;
    let duplicateTicket: any;
    let token: string;
    let secondOrganisation: any;
    let secondRoom: any;
    let secondTicket: any;

    // -------------------- TEST SETUP --------------------

    beforeAll(async () => {
        // Create first organisation
        organisation = await prisma.organisation.create({
            data: {
                name: `Merge Test Org ${suffix}`
            }
        });

        // Create admin user
        user = await prisma.user.create({
            data: {
                name: "Merge Test User",
                email: `merge-${suffix}@test.com`,
                passwordHash: "test-password"
            }
        });

        // Create watcher user
        watcherUser = await prisma.user.create({
            data: {
                name: "Merge Watcher",
                email: `watcher-${suffix}@test.com`,
                passwordHash: "test-password"
            }
        });

        // Add both users to first organisation
        await prisma.membership.createMany({
            data: [
                {
                    userId: user.id,
                    organisationId: organisation.id,
                    role: "ADMIN"
                },
                {
                    userId: watcherUser.id,
                    organisationId: organisation.id,
                    role: "USER"
                }
            ]
        });

        // Create rooms in first organisation
        originalRoom = await prisma.room.create({
            data: {
                name: `Original Room ${suffix}`,
                organisationId: organisation.id
            }
        });

        duplicateRoom = await prisma.room.create({
            data: {
                name: `Duplicate Room ${suffix}`,
                organisationId: organisation.id
            }
        });

        // Create original ticket
        originalTicket = await prisma.ticket.create({
            data: {
                title: "Original Ticket",
                description: "This is the original ticket",
                organisationId: organisation.id,
                roomId: originalRoom.id,
                createdById: user.id
            }
        });

        // Create duplicate ticket
        duplicateTicket = await prisma.ticket.create({
            data: {
                title: "Duplicate Ticket",
                description: "This is the duplicate ticket",
                organisationId: organisation.id,
                roomId: duplicateRoom.id,
                createdById: user.id
            }
        });

        // Generate authentication token for first organisation
        token = jwt.sign(
            {
                userId: user.id,
                organisationId: organisation.id,
                role: "ADMIN"
            },
            secret
        );

        // Add comment to duplicate ticket
        await prisma.comment.create({
            data: {
                content: "Comment from duplicate ticket",
                ticketId: duplicateTicket.id,
                organisationId: organisation.id,
                authorId: user.id
            }
        });

        // Add same watcher to both tickets
        await prisma.ticketWatcher.createMany({
            data: [
                {
                    ticketId: originalTicket.id,
                    organisationId: organisation.id,
                    userId: watcherUser.id
                },
                {
                    ticketId: duplicateTicket.id,
                    organisationId: organisation.id,
                    userId: watcherUser.id
                }
            ]
        });

        // Create second organisation
        secondOrganisation = await prisma.organisation.create({
            data: {
                name: `Second Merge Test Org ${suffix}`
            }
        });

        // Create room in second organisation
        secondRoom = await prisma.room.create({
            data: {
                name: `Second Organisation Room ${suffix}`,
                organisationId: secondOrganisation.id
            }
        });

        // Create ticket in second organisation
        secondTicket = await prisma.ticket.create({
            data: {
                title: "Second Organisation Ticket",
                description: "Ticket belonging to another organisation",
                organisationId: secondOrganisation.id,
                roomId: secondRoom.id,
                createdById: user.id
            }
        });
    });

    // -------------------- MERGE SUCCESS TEST --------------------

    it("should merge duplicate ticket into original ticket", async () => {
        const response = await request(app)
            .post(`/api/v1/tickets/${duplicateTicket.id}/merge`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                targetTicketId: originalTicket.id
            });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.merge.duplicateTicketId).toBe(duplicateTicket.id);
        expect(response.body.merge.targetTicketId).toBe(originalTicket.id);

        // Duplicate ticket should be closed
        const updatedDuplicate = await prisma.ticket.findUnique({
            where: { id: duplicateTicket.id }
        });

        expect(updatedDuplicate?.status).toBe("CLOSED");

        // Comment should move to original ticket
        const comments = await prisma.comment.findMany({
            where: {
                ticketId: originalTicket.id
            }
        });

        expect(comments).toHaveLength(1);
        expect(comments[0]?.content).toBe("Comment from duplicate ticket");

        // Watcher should exist only once on original ticket
        const watchers = await prisma.ticketWatcher.findMany({
            where: {
                ticketId: originalTicket.id
            }
        });

        expect(watchers).toHaveLength(1);
        expect(watchers[0]?.userId).toBe(watcherUser.id);

        // No watcher should remain on duplicate ticket
        const oldWatchers = await prisma.ticketWatcher.count({
            where: {
                ticketId: duplicateTicket.id
            }
        });

        expect(oldWatchers).toBe(0);
    });
    // -------------------- MERGE ALREADY MERGED TEST --------------------

    it("should reject merging an already merged ticket", async () => {
        const response = await request(app)
            .post(`/api/v1/tickets/${duplicateTicket.id}/merge`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                targetTicketId: originalTicket.id
            });

        expect(response.status).toBe(409);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
            "This ticket has already been merged"
        );
    });

    it("should reject merging a ticket into itself", async () => {
        const response = await request(app)
            .post(`/api/v1/tickets/${originalTicket.id}/merge`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                targetTicketId: originalTicket.id
            });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
            "A ticket cannot be merged into itself"
        );
    });
    
    // -------------------- CROSS ORGANISATION MERGE TEST --------------------

    it("should reject merging a ticket from another organisation", async () => {
        const response = await request(app)
            .post(`/api/v1/tickets/${duplicateTicket.id}/merge`)
            .set("Authorization", `Bearer ${token}`)
            .send({
                targetTicketId: secondTicket.id
            });

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe(
            "One or both tickets were not found"
        );
    });

    // -------------------- TEST CLEANUP --------------------

    afterAll(async () => {
        if (duplicateTicket && originalTicket) {
            await prisma.ticketMerge.deleteMany({
                where: {
                    duplicateTicketId: duplicateTicket.id
                }
            });
        }

        // Delete second organisation ticket
        if (secondTicket) {
            await prisma.ticket.deleteMany({
                where: {
                    id: secondTicket.id
                }
            });
        }

        // Delete second organisation room
        if (secondRoom) {
            await prisma.room.deleteMany({
                where: {
                    id: secondRoom.id
                }
            });
        }

        // Delete second organisation
        if (secondOrganisation) {
            await prisma.organisation.deleteMany({
                where: {
                    id: secondOrganisation.id
                }
            });
        }

        const ticketIds = [
            duplicateTicket?.id,
            originalTicket?.id
        ].filter(Boolean);
        

        if (ticketIds.length > 0) {
            await prisma.ticketWatcher.deleteMany({
                where: {
                    ticketId: { in: ticketIds }
                }
            });

            await prisma.comment.deleteMany({
                where: {
                    ticketId: { in: ticketIds }
                }
            });

            await prisma.ticketEvent.deleteMany({
                where: {
                    ticketId: { in: ticketIds }
                }
            });

            await prisma.ticket.deleteMany({
                where: {
                    id: { in: ticketIds }
                }
            });
        }

        const roomIds = [
            originalRoom?.id,
            duplicateRoom?.id
        ].filter(Boolean);

        if (roomIds.length > 0) {
            await prisma.room.deleteMany({
                where: {
                    id: { in: roomIds }
                }
            });
        }

        const userIds = [
            user?.id,
            watcherUser?.id
        ].filter(Boolean);

        if (userIds.length > 0) {
            await prisma.membership.deleteMany({
                where: {
                    userId: { in: userIds }
                }
            });

            await prisma.user.deleteMany({
                where: {
                    id: { in: userIds }
                }
            });
        }

        if (organisation) {
            await prisma.organisation.deleteMany({
                where: {
                    id: organisation.id
                }
            });
        }

        await prisma.$disconnect();
    });
});
