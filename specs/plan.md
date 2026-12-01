# CompetitorPulse: plan

Status: draft for review. Date: 1 Dec 2026.

This file states the design of the system in `spec.md`. The requirement ids (for example `R2.4`) refer to that file.

## 1. Stack

| Part | Choice | Reason |
| --- | --- | --- |
| Backend | Node.js 22, TypeScript (strict), NestJS 11 | The brief prefers TypeScript. NestJS has modules and dependency injection. The tests use dependency injection to replace the LLM connector, the source client and the clock. |
| Database | PostgreSQL 17 | A real database with transactions and row locks. |
| Migrations | Knex 3 | The brief names Knex. One command applies all migrations. |
| Database access | Knex query builder, no ORM | The queries are few and specific. One file, `knex.tables.ts`, holds the table names and the row types. |
| Configuration | `zod` schema for the environment variables | R10.4a: an invalid value stops the backend and names the variable. |
| Backend tests | Jest, Supertest, Testcontainers (PostgreSQL) | Integration tests use a real database, not a mock of it. |
| Frontend | React 19, Vite, TypeScript, React Router, TanStack Query | TanStack Query gives the 5-second refresh (R9.9) with little code. |
| Frontend tests | Vitest, React Testing Library | Tests for the status texts and the summary texts (R9.3, R9.7). |
| Package manager | pnpm, one workspace with `backend` and `frontend` | One lock file and one install command for the two packages. |
| Containers | Docker Compose | R10.1. |

Alternatives that this plan does not use:

- **Fastify with Drizzle.** Less code, but no dependency injection in the framework. The fakes in the tests (section 6) need it.
- **BullMQ and Redis for the poll queue and the summary queue.** The database already holds the due times and the `PENDING` snapshots, so the database is the queue. Redis is one more service for no gain at this size.
- **Prisma.** Good migrations, but the partial indexes and the `FOR UPDATE` lock are simpler in plain SQL.

## 2. Repository layout

### 2.1 Top level

```
competitor-pulse/
  README.md
  docker-compose.yml
  .env.example
  specs/                 spec.md, plan.md, tasks.md
  listing-source/        the provided source, copied without changes
  mock-llm/              the provided mock LLM, copied without changes
  backend/
  frontend/
```

### 2.2 Backend: four layers

The backend has four layers. Each layer has one folder in `backend/src`.

```
backend/src/
  main.ts
  app.module.ts
  api/                        HTTP transport
    common/                   exception filter, validation pipe
    dto/                      request and response types of the API (R8)
    competitor.controller.ts
    snapshot.controller.ts
    status.controller.ts
    health.controller.ts
  app/                        use cases: NestJS modules and services
    competitor/               add, list, pause, resume, remove
    polling/                  scheduler loop, poll transaction
    summary/                  summary worker
    retention/                hourly cleanup
    status/                   scheduler lag, LLM calls of the day
  domain/                     rules of the service: pure TypeScript
    entities/                 competitor, listing, snapshot, usage record
    enums/                    one file for each enum, and index.ts
    value-objects/            price detail, change entry, poll result, summary result
    interfaces/               ports: clock, source client, LLM connector
    competitor/               validate-competitor-id
    listing/                  normalise-text, parse-price, format-price, listings-equal
    polling/                  classify-response, decide-change, is-quiet
    summary/                  initial-summary, build-summary-request, parse-summary-answer, next-attempt
  infra/                      adapters to the outside
    config/                   environment schema (R10.4)
    data/
      knex/                   knex module, knexfile, knex.tables.ts (table names and row types), migrations/
        dal/                  query functions: one folder for each table, one function for each file
      mappers/                database row to entity, and entity to row
    source/                   HTTP client of the source, rate gate
    llm/                      LLM connector, usage recorder (R11)
    clock/                    system clock
    utils/                    general helpers that have no rule of the service (for example sleep)
backend/test/
  acceptance/                 the tests of R10.8
  utils/
    fakers/                   fake source server, fake LLM connector, fake clock
    database/                 Testcontainers setup
```

Rules for the layers:

| Layer | Contains | Can import from |
| --- | --- | --- |
| `domain` | Entities, enums, value objects, interfaces, and pure functions. No NestJS, no Knex, no `fetch`, no clock. | Nothing outside `domain`. |
| `app` | One module and its services for each use case. Transactions and loops. | `domain` and `infra`. A service calls the query functions in `infra/data/knex/dal` directly. |
| `infra` | The query functions of the database, and the implementation of each interface in `domain/interfaces`. | `domain`. |
| `api` | Controllers and DTOs. No rules of the service. | `app` and `domain`. |

- An ESLint rule (`no-restricted-imports` for each layer folder) fails the linter if a file breaks the "Can import from" column.
- **Interfaces.** An interface in `domain/interfaces` is for a part that a test replaces with a fake: the clock, the source client and the LLM connector. One file for each interface (`clock.interface.ts`). A type that one file uses stays in that file.
- **Database access.** There is no repository interface and no repository class. A query function has the signature `fn(services: { knex }, params)`. The `knex` value is the Knex instance or a transaction, so one transaction can call many query functions. A service injects the Knex instance and calls the functions. Tests use a real PostgreSQL, not a fake of these functions.
- **Enums.** Each enum is in `domain/enums`, one file for each enum (`poll-status.enum.ts`).
- **Helpers.** A helper that has a rule of the service is a function in its `domain` folder. A helper with no rule of the service is in `infra/utils`. No other folder has a `utils` or `helpers` file.
- **Tests.** A unit test is next to its file (`parse-price.spec.ts`). An integration test is next to its file with the suffix `.int-spec.ts`. Only the acceptance tests and the fakers are in `backend/test`.

### 2.3 Frontend: modules

The frontend has one module for each entity. Each module has the same folders.

```
frontend/src/
  main.tsx
  App.tsx                     router
  pages/                      one thin file for each route
    CompetitorListPage.tsx
    CompetitorTimelinePage.tsx
  modules/
    Competitor/
      api/                    requests to /api/competitors
      queries/                TanStack Query keys and hooks
      components/             CompetitorList, AddCompetitorForm, StateFilter, CompetitorRow
      hooks/                  hooks that are not queries
      constants/              refresh interval, filter options
      enums/                  competitor state, poll status
      types/                  one file for each type
      utils/                  competitor status text (R9.3)
      index.ts                the public surface of the module
    Snapshot/
      api/                    requests to /api/competitors/:id/snapshots
      queries/
      components/             Timeline, SnapshotCard, ChangeList, SummaryText
      constants/              page size, refresh limits (R9.10)
      enums/                  summary status, summary error
      types/
      utils/                  summary text (R9.7), merge of refreshed snapshots (R9.10a)
      index.ts
  shared/
    api/                      HTTP client, API error type
    components/               components that two modules use
    utils/                    helpers that two modules use
```

Rules for the modules:

- A file outside a module imports from the module only through its `index.ts`.
- A page has no logic. It reads the route and renders components of the modules.
- A module has only the folders that it needs. An empty folder does not exist.
- A unit test is next to its file (`summaryText.test.ts`).

## 3. Architecture

One backend process has four background loops and one HTTP API. All of them share the database.

```
                +--------------------+
  browser ----> | frontend (nginx)   | --/api--> +-----------------------------+
                +--------------------+           | backend (one process)       |
                                                 |                             |
                                                 |  API controllers            |
  listing-source <--- rate gate <--------------- |  polling loop               |
  (HTTP, 5 req/s)                                |  summary worker --> LLM     | ---> mock-llm
                                                 |  retention job    connector |      or a real provider
                                                 +--------------+--------------+
                                                                |
                                                          PostgreSQL
```

### 3.1 The `domain` folder

All rules that decide something are pure functions in the `domain` folders of section 2.2. They take values and return values. They do not read the clock, the database or the network. Thus each rule in the spec has a fast unit test.

| Function | Requirement |
| --- | --- |
| `validateCompetitorId(text)` | R1.2 to R1.4 |
| `normaliseText(value)` | R4.2 |
| `parsePrice(text)` and `formatPrice(detail)` | R4.3 to R4.8 |
| `classifyResponse(httpResult)` gives `OK`, `INCOMPLETE`, `NOT_LISTED` or `FAILED` | R3.1, R3.2 |
| `decideChange(lastListing, listedFlag, pollResult)` gives `changed`, the change list and the new state | R5.1 to R5.5 |
| `initialSummary(changeList)` | R6.1 |
| `isQuiet(createdAt, lastChangedAt, now, hours)` | R2.1a |
| `buildSummaryRequest(batch, batchSize)` | R6.9 to R6.9b, R6.15 |
| `parseSummaryAnswer(text, batch, batchSize)` | R6.14 to R6.19 |
| `nextAttempt(attempts, maxAttempts, now)` | R6.20 |

### 3.2 Polling

- **Rate gate.** One object holds the earliest time of the next request. It has two methods.
  - `waitUntilOpen` compares the current time with that time. If the current time is earlier, it sleeps and compares again. It does not move the time.
  - `tryAcquire` compares the current time with that time and does not sleep. If the current time is earlier, it returns `false`. If not, it moves the time forward by `1 / SOURCE_MAX_RPS` seconds and returns `true` (R2.4). The comparison and the move have no `await` between them.
- **`429`.** The gate sets its time to the later of two values: its current value, and the current time plus the `Retry-After` time (R2.5, R2.6). Thus a later `429` cannot make an existing wait shorter.
- **Scheduler loop.** Each pass of the loop does these steps in this order:
  1. Call `waitUntilOpen`.
  2. Select the due competitor with the earliest due time that has no poll in progress (R2.2, R2.3, R2.10). If no competitor is due, sleep 500 ms and start the next pass.
  3. Call `tryAcquire`. If it returns `false`, a `429` closed the gate during the select. Then start the next pass. The next pass waits and selects again.
  4. Send the request immediately. Do not wait for the answer (R2.9).
- **Order of these steps.** Nothing is between `tryAcquire` and the request. This order gives two guarantees.
  - A `429` that arrives during the select still delays the next request.
  - After a `429` wait, the loop polls the competitor with the earliest due time first. This is often the competitor that got the `429` (R2.3).
- **Polls in progress.** A set in memory holds the internal identities with a poll in progress. One backend process makes this sufficient. After a restart the set is empty, which is correct.
- **Source client.** `fetch` with an `AbortSignal` timeout (R2.8). It returns a typed result: status, body text, or the error kind.
- **Poll transaction.** One database transaction does all the writes of one poll:
  1. Lock the competitor row by internal identity (`SELECT … FOR UPDATE`). If the row does not exist, stop (R1.20a).
  2. Call `decideChange`.
  3. Insert a `listings` row if the listing becomes the last listing.
  4. Insert the `snapshots` row, with `summary_status` from `initialSummary`.
  5. Update the competitor: last listing, listed flag, due time (R2.1), and the three `last_*` columns.

The snapshot exists after this transaction. Summary work starts later and in a different transaction (R3.6).

### 3.3 Summary worker

One loop does one pass, then sleeps a maximum of 5 seconds (R6.3a). If the pass sent a batch, the next pass starts immediately. One pass:

1. Set `CAP_EXPIRED` on old `CAP_REACHED` snapshots (R6.4b).
2. Count the usage records of the current UTC day. If the count is at the cap, set `CAP_REACHED` on the ready `PENDING` snapshots and stop (R6.11).
3. Select the batch (R6.6). Set selected `CAP_REACHED` snapshots to `PENDING` (R6.6a).
4. Call the connector with the text from `buildSummaryRequest`.
5. Give the answer to `parseSummaryAnswer`. For each snapshot, write `READY`, or the next retry time, or `FAILED` (R6.19, R6.20).

Because only this loop makes LLM calls and it makes one at a time (R6.5), the count in step 2 has no race.

### 3.4 LLM connector

- The interface `LlmConnector` is in `domain/interfaces`. Its implementation is in `infra/llm`. It has one method: `complete({ operation, system, user, itemCount })`. It returns `{ ok: true, text }` or `{ ok: false, error }` (R11.2).
- It inserts the usage record, sends the request with `fetch` and a timeout, then updates the record (R11.7).
- It is the only file that reads `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` (R11.3).
- Tests replace it with `FakeLlmConnector` through NestJS dependency injection (R11.10, R11.11).

### 3.5 Retention job

Each hour, in this order (R7.2, R7.3, R11.9):

1. Remove snapshots older than `RETENTION_DAYS` in groups of 5,000 rows until no such rows remain.
2. Set `last_polled_at` and `last_status` to `null` on each competitor whose `last_polled_at` is older than the limit. Do the same for `last_changed_at`. Thus the list view agrees with the snapshots that remain (R8.1). The last listing and the listed flag do not change.
3. Remove `listings` rows that are older than the limit, that no snapshot uses, and that are not a last listing. Also in groups of 5,000 rows.
4. Remove usage records older than the limit.

### 3.6 Clock

All code gets the current time from an injected `Clock`. The interface is in `domain/interfaces`. The system clock is in `infra/clock`. The fake clock is in `backend/test/utils/fakers`. Tests use a fake clock. This makes the tests of the due time, the 24 hours, the UTC day and the retry time exact and fast.

## 4. Database schema

Four tables. Time columns are `timestamptz`. Enum-like columns are `text` with a `CHECK` constraint.

### `competitors`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` primary key | The internal identity (R1.20). |
| `public_id` | `text` unique | The id that the user sends. A removed row frees it (R1.21). |
| `state` | `text` | `ACTIVE` or `PAUSED`. |
| `created_at` | `timestamptz` | |
| `due_at` | `timestamptz` | The due time. |
| `last_listing_id` | `bigint` null, refers to `listings` | The last listing. |
| `listed` | `boolean` null | The listed flag. `null` is "not set". |
| `last_polled_at`, `last_status`, `last_changed_at` | null | Copies for the list view, written in the poll transaction. |

Indexes:

- `(due_at) WHERE state = 'ACTIVE'` for the scheduler.
- `(last_listing_id)` for step 3 of the retention job.

### `listings`

One row for each version of a listing. Snapshots with no change refer to the same row (spec section 4, decision 3).

| Column | Type |
| --- | --- |
| `id` | `bigserial` primary key |
| `competitor_id` | `uuid`, refers to `competitors`, `ON DELETE CASCADE` |
| `title`, `tagline`, `description` | `text` |
| `price_original_text` | `text` |
| `price_amount_cents` | `integer` null. `parsePrice` gives no amount above 2,147,483,647 (R4.6). |
| `price_currency` | `char(3)` null |
| `price_period` | `text` null |
| `created_at` | `timestamptz` |

### `snapshots`

One row for each poll.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigserial` primary key | Sent as a string in the API. |
| `competitor_id` | `uuid`, `ON DELETE CASCADE` | |
| `fetched_at` | `timestamptz` | |
| `status` | `text` | `OK`, `INCOMPLETE`, `NOT_LISTED`, `FAILED`. |
| `error` | `text` null | |
| `listing_id` | `bigint` null, refers to `listings` | Set for `OK` snapshots. |
| `partial_listing` | `jsonb` null | Set for `INCOMPLETE` snapshots only: the present fields. |
| `changed` | `boolean` | |
| `first_listing` | `boolean` | R5.5. |
| `changes` | `jsonb` | The change list. |
| `summary` | `text` null | |
| `summary_status` | `text` | |
| `summary_error` | `text` null | |
| `summary_attempts` | `integer` default 0 | |
| `summary_retry_at` | `timestamptz` null | |

Indexes:

- `(competitor_id, fetched_at DESC)` for the timeline and its pages (R8.5, R8.6).
- `(fetched_at) WHERE summary_status IN ('PENDING', 'CAP_REACHED')` for the summary worker. This index stays small.
- `(fetched_at)` for the retention job.
- `(listing_id)` for step 3 of the retention job.

### `llm_usage`

| Column | Type |
| --- | --- |
| `id` | `bigserial` primary key |
| `called_at` | `timestamptz` |
| `operation`, `model` | `text` |
| `result` | `text` null |
| `item_count` | `integer` |
| `duration_ms` | `integer` null |
| `prompt_tokens`, `completion_tokens` | `integer` null |

Index: `(called_at)`. It has no reference to a competitor (R11.8).

## 5. Docker Compose

| Service | Image or build | Port | Notes |
| --- | --- | --- | --- |
| `db` | `postgres:17-alpine` | none on the host | Health check with `pg_isready`. Data in a named volume. |
| `migrate` | the backend image | none | Runs `knex migrate:latest` and stops. Starts after `db` is healthy. |
| `backend` | `./backend` | `3000` | Starts after `migrate` completes with success (R10.2). |
| `frontend` | `./frontend` | `8080` | nginx serves the built files and sends `/api` to `backend`. |
| `listing-source` | `node:22-alpine` with the provided file | `4002` | The port is open on the host for the `/control` endpoints. |
| `mock-llm` | `python:3.13-alpine` with the provided file | `4001` | The port is open on the host for the `/control` endpoints. |

To use a different source or LLM, an operator sets `SOURCE_BASE_URL`, `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` in `.env`. The compose file reads them with the provided services as defaults (R10.6).

## 6. Tests

The test of each task comes before its code.

| Level | Tool | What it covers |
| --- | --- | --- |
| Unit | Jest | Each function in `domain`. The tables in the spec (R3.1, R5.1, R6.1, R9.3, R9.7) become table-driven tests. |
| Integration | Jest, Testcontainers, fakes | The poll transaction, the scheduler with the rate gate, the summary worker, the retention job, and the API. |
| Acceptance | Jest, Supertest, fake source | The six tests of R10.8, from "add a competitor" to "read the timeline". |
| Frontend | Vitest | The two text tables and the filter. |
| Manual check | Compose | The full system with the provided source and mock LLM, with the `/control` endpoints. |

The fakes:

- **Fake source.** A small HTTP server inside the test process. A test sets the next answers for each id: a listing, `404`, `429` with `Retry-After`, `500`, a delay, a body that is not JSON. It also records the start time of each request, so a test can prove R2.4.
- **Fake LLM connector.** A test sets the next results: a text, a timeout, an error, a JSON answer with a missing entry (R11.11).
- **Fake clock.** A test moves the time forward.

## 7. Build order

`tasks.md` will divide this into small tasks. Each step ends with green tests before the next step starts.

1. Workspace, backend skeleton, configuration schema, database and migrations, Compose with `db` and `migrate`.
2. `domain`: id validation, text normalisation, price parsing and format.
3. `domain`: response classification and the change table.
4. Tracking API: add, list, remove.
5. Source client, rate gate, scheduler loop, poll transaction. Snapshots API with pages. Add `listing-source` to Compose and do the first check with the real source.
6. LLM connector with usage records. Summary worker with batch size 1, retries, and the cap with `CAP_REACHED` as a final status. Add `mock-llm` to Compose and check with the real mock.
7. Retention job, `GET /api/status`.
8. Frontend: the two views, status texts, summary texts, refresh.
9. Compose with all six services. The six acceptance tests of R10.8 are green. README, first version.
10. Pause and resume, the state filter, the two-step remove in the frontend.
11. `CAP_REACHED` waits for a later day, `CAP_EXPIRED`.
12. Quiet competitors.
13. Batches of more than 1.
14. README, final version. Full manual check with the `/control` endpoints.

Steps 1 to 9 give a complete system that agrees with the brief. Step 9 is the first complete milestone. Steps 10 to 13 add the other decisions one at a time.

## 8. Decisions in this plan that the spec left open

- **The database is the queue.** No Redis.
- **Polls in progress are in memory.** This is correct for one backend process only (spec section 5).
- **The list view reads copies on the competitor row** (`last_polled_at`, `last_status`, `last_changed_at`). The alternative is a query of the snapshots for each competitor on each list request.
- **Remove with `ON DELETE CASCADE`, with no flag that hides a row.** A removed competitor leaves no rows except its usage records.
- **`INCOMPLETE` snapshots keep their fields in a `jsonb` column**, not in `listings`. They are never a last listing.
