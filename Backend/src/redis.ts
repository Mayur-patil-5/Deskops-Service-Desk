import "dotenv/config";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL;

const isTestEnvironment = process.env.NODE_ENV === "test";

if (!redisUrl && !isTestEnvironment) {
    throw new Error("REDIS_URL is not configured");
}

const redisConnection = isTestEnvironment
    ? null
    : new Redis(redisUrl!, {
        maxRetriesPerRequest: null,
    });

export default redisConnection;