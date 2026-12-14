# Lab 4 — Secure Connect and Communication Platform

Backend application built strictly with **Node.js**, **Express.js**, **JWT (`jsonwebtoken`)**, **`bcrypt`**, **`dotenv`**, **Socket.IO**, and **MongoDB (`mongoose`)** (with automatic local JSON file persistence fallback when `MONGO_URI` is left blank).

## Setup & Run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Review `.env` (already configured with `PORT=5000` and `JWT_SECRET`; optionally set `MONGO_URI` to connect to MongoDB).
3. Start the server:
   ```bash
   node server.js
   ```
   Open `http://localhost:5000` for the built-in test UI, or test via Postman.
4. Run automated end-to-end verification:
   ```bash
   npm test
   ```

## API Endpoints

### Auth (`/api/auth`)
- `POST /api/auth/signup` — Register user (`username`, `email`, `password`, optional `role`: `user` | `admin`)
- `POST /api/auth/login` — Verify credentials, return JWT & set `token` HTTP-only cookie
- `POST /api/auth/logout` — Clear `token` cookie
- `GET /api/auth/me` — Protected profile route

### Protected & RBAC
- `GET /api/protected` — Any authenticated user
- `GET /api/admin/users` — Admin only (`role === "admin"`)
- `GET /api/admin/notes` — Admin only
- `PATCH /api/admin/users/:id/role` — Admin only

### Notes CRUD (`/api/notes`, JWT required)
- `POST /api/notes` — Create a note (`title`, `content`)
- `GET /api/notes` — List current user's notes
- `GET /api/notes/:id` — Get note by ID (owner or admin)
- `PUT /api/notes/:id` / `PATCH /api/notes/:id` — Update note (owner or admin)
- `DELETE /api/notes/:id` — Delete note (owner or admin)

### Real-Time Chat (Socket.IO)
- Authenticate connection with `auth: { token }` (or `Authorization: Bearer ...` / `Cookie: token=...`)
- Events: `joinRoom`, `leaveRoom`, `chatMessage`
