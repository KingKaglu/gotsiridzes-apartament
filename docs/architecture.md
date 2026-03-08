# Architecture Overview

## Structure
- `apps/server`: Express + Socket.IO server, deterministic Hold'em engine, reconnect/session services, Prisma schema.
- `apps/web`: React/Vite/Tailwind client for landing, table setup, join flow, lobby, and gameplay table.
- `packages/shared`: Shared contracts, Zod event schemas, card/deck utilities, hand evaluator, side-pot settlement.

## Runtime Layers
- **Transport**: Socket.IO gateway validates payloads via Zod and enforces turn/order/idempotency checks.
- **Domain**: `TableEngine` is server-authoritative and state-machine driven (`waiting_for_players -> preflop -> flop -> turn -> river -> showdown -> hand_complete`).
- **Persistence**: Prisma schema models users/sessions/tables/games/hands/actions.
- **Cache/Coordination**: Redis-backed `SessionStore` and `PresenceStore` with in-memory fallback.

## Deterministic Rules
- Dealer/button and blind rotation including heads-up rules.
- Street progression and turn order per street.
- Action validation (`fold/check/call/bet/raise/all_in`) with min-raise checks.
- Main/side pots via contribution slicing.
- Showdown via 5-of-7 evaluator and exact tie splitting.
- Odd-chip rule: allocate remainder chips from first active seat left of button clockwise.

## Security Model
- Server computes all legal actions, hand outcomes, pot amounts, and stack updates.
- Clients only submit intents; invalid/out-of-turn/stale payloads are rejected.
- Public and private state are separated; hole cards are sent only to owning player sockets.

## Scalability Readiness
- Table/game state currently in memory behind registry abstraction.
- Redis helpers in place for presence/session mapping and horizontal coordination expansion.
- Socket contract typed in shared package for multi-node compatibility.
