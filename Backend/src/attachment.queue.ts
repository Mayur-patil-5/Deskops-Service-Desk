import { Queue } from "bullmq";
import redisConnection from "./redis.js";

const attachmentQueue =
    redisConnection === null
        ? null
        : new Queue("attachment-processing", {
            connection: redisConnection,
            defaultJobOptions: {
                attempts: 3,
                backoff: {
                    type: "exponential",
                    delay: 2000,
                },
                removeOnComplete: true,
                removeOnFail: false,
            },
        });

export default attachmentQueue;