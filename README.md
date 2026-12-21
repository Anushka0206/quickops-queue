# QuickOps queue

Request triage and assignment app: Next.js, TypeScript and SQLite (Node's built-in `node:sqlite`).

## Setup and run
Requires Node 22.13 or newer.

    npm ci
    npm run dev                    # http://localhost:3000
    npm test
    npm run build && npm start     # production

The database is `data/quickops.db` (override with `DB_FILE`). It is seeded from `data/seed.json` on first run. To reset, stop the server and delete the database file.

## API
| Route | Result |
|---|---|
| `GET /api/agents` | Agents |
| `GET /api/requests` | Requests with `agentId` and `reason` |
| `POST /api/requests` | Body `{title, priority, skill, effortPoints}`. 201, or 400 with field errors |
| `POST /api/assign` | `{assignedCount, unassignedIds, unassigned: [{id, reason}]}` |

Server failures return 500; unsupported methods return 405.

## Screenshot
![Queue after assignment](docs/queue.png)

## Design Notes
**Data model.** `agents` (skills stored as a JSON array) and `requests`, which hold a nullable `agentId` and `reason`. Used capacity is derived from assigned requests, so there is no counter to drift.

**Algorithm.** `lib/rules.ts` is a pure function: subtract existing assignments, sort unassigned requests by priority, createdAt and ID, then give each to the eligible agent with the most capacity left (lowest ID on ties). Choosing the most capacity before assignment is equivalent to most after, since effort is the same for every candidate. The run happens in one `BEGIN IMMEDIATE` transaction, so overlapping runs cannot double-book.

**Seed result.** 6 assigned; R105 `no_matching_skill`; R106 and R108 `no_capacity`.

**Assumptions**
- A request has no reason until a run has considered it.
- Unassigned requests are retried and their reason recalculated on every run.
- Titles are trimmed before length validation. Unknown body fields are ignored.
- IDs are compared as plain strings.
- Requests are never completed or removed, so capacity is not released.
- Submitting the same request twice creates two requests.

**With more time.** Add a request completion state that releases capacity, with API route tests.

**Incomplete items.** No automated API route or UI tests.

**Time spent.** _Fill in before submitting._
