# DeskOps – Multi-Tenant Service Desk Platform

**A centralized platform to manage service requests, track issues, and streamline support operations.**

<p align="center">
  <a href="https://deskops-service-desk-zeta.vercel.app/">Live Application</a> •
  <a href="https://deskops-api.onrender.com/docs">API Documentation</a>
</p>

## Live Demo

**Public Application:** https://deskops-service-desk-zeta.vercel.app/

**Backend API:** https://deskops-api.onrender.com/

**API Documentation:** https://deskops-api.onrender.com/docs

The live application is deployed publicly and corresponds to the source code available in this GitHub repository.

### Demo Login Credentials

The application uses authentication. Use the following test account to explore the application:

| Field | Credentials |
|---|---|
| Email | mayur.test@example.com |
| Password | Mayur123 | 

**Note:** These credentials should belong to a dedicated demo account, not a personal or production administrator account.

## About the Project

DeskOps is a multi-tenant Service Desk Management Platform designed to help organizations manage internal service requests and support operations from one place.

Organizations can create tickets, assign work, track ticket status, communicate through comments, and monitor ticket activity.

The platform follows a tenant-based architecture that keeps organizational data separated.

## Key Features

- **Multi-Tenant Architecture:** Organization-level data separation.
- **Authentication:** Secure login using JWT-based authentication.
- **Ticket Management:** Create, view, and manage service tickets.
- **Ticket Assignment:** Assign tickets and manage responsibilities.
- **Ticket Lifecycle:** Update ticket statuses and track progress.
- **Activity Timeline:** Track ticket status changes and activities.
- **Comments:** Communicate through ticket comments.
- **Ticket Watching:** Follow tickets and monitor updates.
- **Duplicate Ticket Management:** Merge duplicate tickets.
- **File Attachments:** Upload and manage ticket-related files.
- **API Documentation:** Explore backend endpoints through Swagger UI.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Routing | React Router |
| API Communication | Axios |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | JWT, bcrypt |
| File Storage | Supabase Storage / S3-compatible storage |
| Background Jobs | Redis, BullMQ |
| API Documentation | Swagger |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## Project Structure

```text
Deskops-Service-Desk/
│
├── Backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   ├── package.json
│   └── .env.example
│
├── Frontend/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── Docs/
│
├── .gitignore
└── README.md
```

## Getting Started – Run Locally

### Prerequisites

- Node.js and npm
- Git
- PostgreSQL database
- VS Code or another code editor

### 1. Clone the Repository

```bash
git clone https://github.com/Mayur-patil-5/Deskops-Service-Desk.git

cd Deskops-Service-Desk
```

### 2. Backend Setup

```bash
cd Backend
npm install
```

Create a `.env` file using `.env.example` and configure your own credentials:

```env
PORT=8000
DATABASE_URL="your_postgresql_connection_string"
JWT_SECRET="your_long_random_secret"
CLIENT_URL="http://localhost:5173"

SUPABASE_URL="your_supabase_project_url"
SUPABASE_SERVICE_ROLE_KEY="your_supabase_service_role_key"
SUPABASE_BUCKET="your_storage_bucket"

REDIS_URL="your_redis_connection_url"
MAX_ATTACHMENT_SIZE_BYTES=5242880
```

Generate Prisma Client and apply migrations:

```bash
npx prisma generate
npx prisma migrate deploy
```

Start the backend:

```bash
npm run dev
```

Backend URL: `http://localhost:8000`

API Documentation: `http://localhost:8000/docs`

### 3. Frontend Setup

Open another terminal:

```bash
cd Frontend
npm install
```

Create a `.env` file:

```env
VITE_API_URL=http://localhost:8000/api/v1
```

Start the frontend:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## Environment Variables

| Variable | Purpose |
|---|---|
| PORT | Backend server port |
| DATABASE_URL | PostgreSQL connection |
| JWT_SECRET | JWT signing secret |
| CLIENT_URL | Frontend URL for CORS |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_SERVICE_ROLE_KEY | Supabase server-side key |
| SUPABASE_BUCKET | Storage bucket |
| REDIS_URL | Redis connection |
| VITE_API_URL | Backend API URL used by frontend |

**Security:** Never commit actual passwords, API keys, database credentials, or `.env` files to GitHub. Use `.env.example` with placeholder values.

## Deployment

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | PostgreSQL |

The deployed frontend communicates with the backend through the configured API URL.

## Project Objective

The objective of DeskOps is to simplify service request management by providing a centralized system for ticket creation, assignment, tracking, and organization-level operations.

The project focuses on secure authentication, tenant isolation, backend architecture, and practical service desk workflows.

## Contributors

- **Mayur Patil**
- **Shiva**

## Source Code

GitHub Repository: https://github.com/Mayur-patil-5/Deskops-Service-Desk

The source code in this repository represents the project deployed at the public live application URL above.

## License

Developed for educational and demonstration purposes.
