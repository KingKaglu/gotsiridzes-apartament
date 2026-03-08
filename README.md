# Poker Nights (Play-Money Multiplayer Texas Hold'em)

Browser-based real-time No-Limit Texas Hold'em for private games with friends.

## What This App Does
- Create private poker tables with configurable blinds, stack size, timer, and seat count.
- Optional blind increase schedule by hand count.
- Join by invite code.
- Play server-authoritative Texas Hold'em with turn validation, side pots, showdown evaluation, and automatic next hand.
- Recover game state after reconnect.
- Persist tables/games/hands/actions to PostgreSQL when DB is available.
- View recent completed hands from the table history panel.
- Rebuy between hands when table settings allow it.
- Displays reconnect/disconnect banners with recovery controls.
- Provides clearer action controls with min/half-pot/pot/max betting hints.

## Tech Stack
- Frontend: React, TypeScript, Vite, Tailwind CSS, Zustand, React Router, Framer Motion
- Backend: Node.js, TypeScript, Express, Socket.IO, Prisma
- Data/infra: PostgreSQL, Redis (with in-memory fallback for local dev)
- Testing: Vitest, Supertest

## Monorepo Structure
- `apps/web`: frontend app
- `apps/server`: backend API/socket server and game engine
- `packages/shared`: shared contracts, validators, poker evaluator, pot manager
- `docs/architecture.md`: architecture notes

## Local Setup
### 1. Install dependencies
```bash
npm install
```
Then generate Prisma client once:
```bash
npm --workspace @poker/server run prisma:generate
```

### 2. Configure environment variables
- Copy [apps/server/.env.example](/D:/newProject/apps/server/.env.example) to `apps/server/.env`
- Copy [apps/web/.env.example](/D:/newProject/apps/web/.env.example) to `apps/web/.env`

### 3. Database setup
- Start PostgreSQL and create a database (default in example: `poker`)
- Run migration:
```bash
npm --workspace @poker/server run prisma:migrate
```
- Generate Prisma client:
```bash
npm --workspace @poker/server run prisma:generate
```

### 4. Redis setup
- Start Redis locally (default: `redis://localhost:6379`)
- If Redis is available, Socket.IO Redis adapter is enabled for multi-instance fanout.
- If Redis is unavailable, app falls back to in-memory behavior.

### 5. Run in development
```bash
npm run dev
```
- Web: `http://localhost:5173`
- Server: `http://localhost:4000`

### 6. Run tests
```bash
npm run test
```

### 7. Build production bundles
```bash
npm run build
```

### 8. Run production mode
```bash
npm run start
```
- Server: `http://localhost:4000`
- Web preview: `http://localhost:4173`

### 9. Run full stack with Docker
```bash
npm run docker:up
```
- Web: `http://localhost:8080`
- Server: `http://localhost:4000`
- Postgres: `localhost:5432`
- Redis: `localhost:6379`

Stop and clean:
```bash
npm run docker:down
```

## Environment Variables
### Server
- `PORT`: backend port
- `CORS_ORIGIN`: allowed frontend origin
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string
- `SESSION_SECRET`: secret for session/token workflows
- `NODE_ENV`: when `production`, server logs use JSON lines suitable for ingestion

### Web
- `VITE_SERVER_URL`: backend base URL

## Socket Contract (Core)
Client -> Server:
- `create_table`, `join_table`, `leave_table`, `take_seat`, `stand_up`, `ready_up`, `start_game`, `player_action`, `rebuy`, `issue_reconnect_token`, `request_reconnect_state`

Server -> Client:
- `table_created`, `table_joined`, `table_state`, `player_joined`, `player_left`, `reconnect_state`, `reconnect_token_issued`, `action_rejected`, `hand_started`, `cards_dealt`, `street_changed`, `showdown_result`, `hand_history_entry`

## Poker Correctness Coverage
Shared + server tests cover:
- hand ranking correctness and deterministic comparison
- wheel straight (`A-2-3-4-5`)
- kicker/tie behavior
- side-pot construction and settlement
- odd-chip deterministic split rule (left of button, clockwise)
- heads-up blind/button behavior
- out-of-turn rejection
- minimum raise enforcement
- blind schedule increment behavior
- rebuy state transition constraints

## Simulation Script
Run many mock hands to stress the engine:
```bash
npm --workspace @poker/server run simulate -- 500
```

## Deployment Notes
- Deploy backend (`apps/server`) with Node 20+ and PostgreSQL/Redis.
- Deploy frontend (`apps/web/dist`) behind any static host/CDN.
- Set `VITE_SERVER_URL` to your backend URL.
- Ensure backend CORS allows the frontend origin.
- Redis adapter auto-enables when `REDIS_URL` is reachable.
- Persisted hand history endpoint: `GET /api/tables/:tableId/history`.
- For container deployments, use:
  - [apps/server/Dockerfile](/D:/newProject/apps/server/Dockerfile)
  - [apps/web/Dockerfile](/D:/newProject/apps/web/Dockerfile)
  - [docker-compose.yml](/D:/newProject/docker-compose.yml)

## Production Security Hardening
- Backend identity is server-assigned; socket clients cannot set `userId`.
- Reconnect via token is validated server-side and private-state access requires table membership.
- Direct HTTP table metadata lookup by table id was removed to reduce table-code leakage.
- Hand history endpoint now requires matching `tableCode` query parameter.
- HTTP responses are sanitized in production (no stack traces or raw internal errors).
- Reconnect endpoint has per-IP rate limiting and payload schema validation.
- CORS is restricted to configured origins (`CORS_ORIGIN`, comma-separated if needed).
- Security headers are applied on API and nginx static hosting.
- Frontend production sourcemaps are disabled.
- Server/shared build output is cleaned before compile to avoid stale artifacts and test files in runtime images.
- `.env*` files are excluded from Docker build context via `.dockerignore`.

## Production Deployment Checklist
1. Set `NODE_ENV=production`.
2. Set a strong `SESSION_SECRET` (startup now rejects default secret in production).
3. Set exact frontend origin(s) in `CORS_ORIGIN`.
4. Use managed PostgreSQL/Redis credentials from secret manager, not committed files.
5. Terminate TLS at load balancer/reverse proxy and serve only HTTPS publicly.
6. Deploy `apps/server` privately (no static file serving from backend process).
7. Deploy only `apps/web/dist` on static host/CDN.
8. Confirm no `.map`, `.env`, `.git`, or backup files are publicly served.
9. Keep logs server-side only; do not expose log endpoints or files.
10. Run `npm run lint && npm run test && npm run build` before release.

## Current Limitations
- Auth is guest-session based (no full account system yet).
- Chat, spectator controls, tournament mode, and host moderation are not yet implemented.
- Reconnect token flow is lightweight and currently tied to guest identity/table context (not full account auth).
- No WAF/DDOS layer is included in-app; production should place API behind a reverse proxy with network-level protections.

## Future Improvements
- Add robust auth providers and secure session lifecycle.
- Expand test matrix with larger randomized property-style betting scenarios.
- Add richer hand-history filtering and replay UI.
