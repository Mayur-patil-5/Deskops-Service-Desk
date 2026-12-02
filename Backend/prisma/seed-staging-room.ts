import "dotenv/config";
import prisma from "../src/db.js";

async function main() {
    const organisationId = "PASTE_YOUR_ORGANISATION_ID_HERE";

    const room = await prisma.room.create({
        data: {
            name: "Staging Room 1",
            organisationId
        }
    });

    console.log("Staging room created:", room.id);
}

main()
    .catch(console.error)
    .finally(async () => {
        await prisma.$disconnect();
    });