-- CreateTable
CREATE TABLE "TicketMerge" (
    "id" TEXT NOT NULL,
    "duplicateTicketId" TEXT NOT NULL,
    "targetTicketId" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketMerge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TicketMerge_duplicateTicketId_key" ON "TicketMerge"("duplicateTicketId");

-- CreateIndex
CREATE INDEX "TicketMerge_targetTicketId_idx" ON "TicketMerge"("targetTicketId");

-- CreateIndex
CREATE INDEX "TicketMerge_organisationId_idx" ON "TicketMerge"("organisationId");

-- AddForeignKey
ALTER TABLE "TicketMerge" ADD CONSTRAINT "TicketMerge_duplicateTicketId_fkey" FOREIGN KEY ("duplicateTicketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMerge" ADD CONSTRAINT "TicketMerge_targetTicketId_fkey" FOREIGN KEY ("targetTicketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketMerge" ADD CONSTRAINT "TicketMerge_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
