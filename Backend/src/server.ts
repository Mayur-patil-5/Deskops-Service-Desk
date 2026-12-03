import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import healthRoutes from "./Routes/health.routes.js";
import authRoutes from "./Auth/auth.routes.js";
import generalLimiter from "./Middlewares/rateLimit.middleware.js";
import helmet from "helmet";
import ticketRoutes from "./Routes/ticket.routes.js";
import assignmentRoutes from "./Routes/assignment.routes.js";
import commentRoutes from "./Routes/comment.routes.js";
import watcherRoutes from "./Routes/watcher.routes.js";
import attachmentRoutes from "./Routes/attachment.routes.js";
import emailWebhookRoutes from "./Routes/email-webhook.routes.js";
import roomRoutes from "./Routes/room.routes.js";
import swaggerUi from "swagger-ui-express";
import swaggerJsdoc from "swagger-jsdoc";
import type { Request, Response, NextFunction } from "express";
dotenv.config();

const app = express();
const swaggerOptions = {
    definition: {
        openapi: "3.0.0",
        info: {
            title: "DeskOps Service Desk API",
            version: "1.0.0",
            description: "API documentation for DeskOps Service Desk"
        },
        servers: [
            {
                url: "https://deskops-api.onrender.com",
                description: "Production server"
            }
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT"
                }
            }
        }
    },
    apis: ["./src/**/*.ts"]
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

app.use(helmet());

const allowedOrigins = [
    "http://localhost:5173",
    "https://deskops-service-desk-zeta.vercel.app"
];

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true
}));

app.use(express.json());

app.use(
    "/docs",
    (req: Request, res: Response, next: NextFunction) => {
        res.removeHeader("Content-Security-Policy");
        next();
    },
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec)
);

app.use("/api/v1", generalLimiter);

app.get("/", (req, res) => {
    res.send("DeskOps Backend is running!");
});

app.use("/api/v1", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/tickets", ticketRoutes);
app.use("/api/v1/assignments", assignmentRoutes);
app.use("/api/v1/comments", commentRoutes);
app.use("/api/v1/watchers", watcherRoutes);
app.use("/api/v1/email-webhook", emailWebhookRoutes);
app.use("/api/v1", attachmentRoutes);
app.use("/api/v1/rooms", roomRoutes);

export default app;