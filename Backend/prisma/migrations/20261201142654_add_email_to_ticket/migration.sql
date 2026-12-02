/*
  Warnings:

  - A unique constraint covering the columns `[inboundEmail]` on the table `Organisation` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[emailReplyToken]` on the table `Ticket` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Comment" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Organisation" ADD COLUMN     "inboundEmail" TEXT,
ADD COLUMN     "inboundRoomId" TEXT,
ADD COLUMN     "inboundServiceUserId" TEXT;

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "emailReplyToken" TEXT;

-- CreateTable
CREATE TABLE "InboundEmailMessage" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "ticketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InboundEmailMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InboundEmailMessage_messageId_key" ON "InboundEmailMessage"("messageId");

-- CreateIndex
CREATE INDEX "InboundEmailMessage_organisationId_idx" ON "InboundEmailMessage"("organisationId");

-- CreateIndex
CREATE INDEX "InboundEmailMessage_ticketId_idx" ON "InboundEmailMessage"("ticketId");

-- CreateIndex
CREATE UNIQUE INDEX "Organisation_inboundEmail_key" ON "Organisation"("inboundEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_emailReplyToken_key" ON "Ticket"("emailReplyToken");
