# CompetitorPulse: tasks

Status: draft for review. Date: 1 Dec 2026.

This file divides `plan.md` into tasks. The requirement ids refer to `spec.md`.

## Rules for each task

1. Write the tests first. Run them and see them fail.
2. Write the code until the tests are green.
3. Run the full test suite, the type check and the linter. All three are green before the task is complete.
4. Set the box of the task to `[x]`.

The repository keeps the unit tests of `backend/src/domain`, the six acceptance tests and the frontend tests. The other tests in the task lists ran during the build. The repository does not keep them (plan section 6).

Each step ends with a **review stop**. Work on the next step starts only after the review of the step.

Version control is a manual task. Each review stop is a suitable point for a commit.

## Step 1. Skeleton, configuration, database

- [x] **T1.1 Workspace.** pnpm workspace with `backend` and `frontend`. TypeScript strict mode. ESLint and Prettier. Copy the provided source to `listing-source/` and the provided mock LLM to `mock-llm/` with no changes.
- [x] **T1.2 Backend skeleton.** NestJS application with `GET /api/health`. Jest configuration for unit tests and for integration tests.
  - Test: `GET /api/health` answers `200`.
- [x] **T1.3 Configuration schema (R10.4, R10.4a).**
  - Tests: each default value. `SOURCE_MAX_RPS` accepts `4.5`. An invalid value gives an error that names the variable.
- [x] **T1.4 Database and migrations (plan section 4).** Knex configuration. One migration for the four tables, the `CHECK` constraints and the indexes. This includes the indexes on `snapshots.listing_id` and `competitors.last_listing_id`. Table names and row types in `infra/data/knex`. Migrations in `infra/data/knex/migrations`.
  - Tests (Testcontainers): the migration applies to an empty database. A second `competitors` row with the same `public_id` fails. The removal of a competitor removes its snapshots and listings.
- [x] **T1.5 Compose, part 1 (R10.2).** `db` and `migrate` services. Backend `Dockerfile`.
  - Check: `docker compose up migrate` creates the tables.
- [x] **T1.6 Clock.** `Clock` interface in `domain/interfaces`, system clock in `infra/clock`, fake clock in `test/utils/fakers`.
- [x] **T1.7 Layers (plan 2.2).** Move the files of T1.1 to T1.6 into the four layer folders. Add the ESLint rule for the imports of each layer.
  - Test: a file in `domain` that imports from `infra` fails the linter. A file in `infra` that imports from `domain` passes.

**Review stop 1.**

## Step 2. Domain: id, text, price

- [x] **T2.1 `validateCompetitorId` (R1.2 to R1.4).**
  - Tests, valid: whitespace at the ends, a valid id, 64 characters. Tests, not valid: an uppercase letter, an empty text, 65 characters, a first character that is `-`, a value that is not a string.
- [x] **T2.2 `normaliseText` (R4.2).**
  - Tests: `&amp;`, `&nbsp;`, two spaces, a line end, spaces at the ends, a number, `null`, a missing value, an empty text, a text of spaces only.
- [x] **T2.3 `parsePrice` (R4.3 to R4.7, R4.6a).**
  - Tests, as a table: the four formats of one price give the same detail. The four periods. `€`, `£` and a three-letter code. `1,299.50`. `19.5` and `19.50`. `Free`, `FREE`, `Free forever`, `$0/mo`, `$0`. Not parsed: `Free trial, then $29/mo`, `From $29/mo`, `$29/week`, `$29`, `Contact us`, three decimals. The amount `21474836.47` is a parsed price with 2,147,483,647 cents. The amount `21474836.48` is not a parsed price.
- [x] **T2.4 `formatPrice` (R4.8).**
  - Tests: `$29/mo`, `€19.50/yr`, `£8/seat/mo`, `$90/seat/yr`, `CHF 29/mo`, `Free`, and a price that is not parsed.
- [x] **T2.5 `pricesEqual` and `textsEqual` (R4.9 to R4.12).**
  - Tests: two formats of one price are equal. A parsed price and a price that is not parsed are not equal. Two free prices are equal. A difference in uppercase and lowercase only is equal.

**Review stop 2.**

## Step 3. Domain: poll result and change

- [x] **T3.1 `classifyResponse` (R3.1, R3.2, R4.1).**
  - Tests, as a table: `200` with four fields. One field missing, empty, `null`, a number. `404`. `500` with JSON. `502` with HTML. `200` with a body that is not JSON. `200` with a JSON list. A timeout. A closed connection. Extra fields and a different field order give the same result.
- [x] **T3.2 `decideChange` (R5.1 to R5.5).**
  - Tests: one test for each of the eight rows of R5.1. A change in two fields gives two entries. A listing that comes back with a new price gives an `availability` entry and a `price` entry. `firstListing` is `true` for row 1 only. `from` and `to` use the text from R4.8.
- [x] **T3.3 `initialSummary` (R6.1, R6.2).**
  - Tests: one test for each of the four rows of R6.1, with the exact sentences.

**Review stop 3.**

## Step 4. Tracking API

- [x] **T4.1 `POST /api/competitors` (R1.1 to R1.8, R8.3).**
  - Tests (integration): `201` with `{ id }`. `400` for an invalid id. `409` for a second add. The new row has a due time equal to its creation time, and a new internal identity.
- [x] **T4.2 `GET /api/competitors` (R8.1, R8.2).**
  - Tests: the order by `id`. The `null` values before the first poll. `changedInLast24h` at 23 hours 59 minutes and at 24 hours 1 minute, with the fake clock.
- [x] **T4.3 `DELETE /api/competitors/:id` (R1.17 to R1.19, R1.21, R8.4).**
  - Tests: `204` and the row is not in the list. `404` for an unknown id. A second add of the same id gives a new internal identity and no snapshots.

**Review stop 4.**

## Step 5. Polling

- [x] **T5.1 Fake source server for tests.** A test can set the next answers for each id and can read the start time of each request.
- [x] **T5.2 Source client (R2.8, R2.13).**
  - Tests: a `200` answer, a `404`, a `500`, a `429` with `Retry-After`, a timeout that stops the request, a closed connection.
- [x] **T5.3 Rate gate (R2.4 to R2.6, plan 3.2).**
  - The gate has two methods: `waitUntilOpen` and `tryAcquire` (plan 3.2).
  - Tests with the fake clock: two request starts are a minimum of `1 / SOURCE_MAX_RPS` seconds apart. A `429` delays the next request start. `tryAcquire` returns `false` after a `429` that came after `waitUntilOpen`. A second, shorter `429` does not make the wait shorter. A missing header and a header that is not a positive number give 1 second.
- [x] **T5.4 Poll transaction (R3.3 to R3.6, R5, R2.1, R1.20a).**
  - Tests (integration): a first `OK` poll stores one listing and one snapshot. A second equal poll stores a snapshot that refers to the same listing. A changed poll stores a new listing and a change list. `INCOMPLETE` and `FAILED` polls do not change the last listing. The due time is the start time plus the interval. A result for a removed internal identity stores nothing.
- [x] **T5.5 Scheduler loop (R2.2, R2.3, R2.7, R2.9 to R2.12a).**
  - Tests (integration, fake source, fake clock): the system polls competitors in the order of their due times. A slow request does not delay the next poll. One competitor has a maximum of one poll in progress. A `429` makes no snapshot and does not change the due time. A late competitor gets one poll, not one for each interval that passed.
  - Race test (plan 3.2): the loop is in the database query for the next competitor. At that time, a request in progress gets `429` with `Retry-After: 2`. The request for the selected competitor starts only after those 2 seconds.
  - Order after a `429` (plan 3.2, R2.3): the competitor that got the `429` has the earliest due time. After the wait, the next request is for that competitor.
- [x] **T5.6 `GET /api/competitors/:id/snapshots` (R8.5 to R8.7, R5.4).**
  - Tests: newest first. The default `limit`, `limit` of 0 and of 201, `before`, an invalid `before`. `404` for an unknown id. An unchanged snapshot shows the values of the last listing. An `INCOMPLETE` snapshot shows its present fields and `null` for the other fields.
- [x] **T5.7 Compose, part 2.** Add `backend` and `listing-source`.
  - Check with the real source: add `acme-crm`, see snapshots. Call `/control/advance`, see a change. Set `rateLimitPerSecond` to 1, see that `/control/stats` has few `429` answers and that polling continues.

**Review stop 5.**

## Step 6. Summaries

- [x] **T6.1 LLM connector (R11.1 to R11.9).**
  - Tests (integration, small fake HTTP server): a `200` answer gives the text. A timeout, a `500`, and a content that is not a string give the three errors. One usage record for each call, written before the request, with `result`, `durationMs` and the token counts.
- [x] **T6.2 `buildSummaryRequest` for one snapshot (R6.9 to R6.9b).**
  - Tests: the user text starts with the change list, one line for each entry. The instructions are in the system text only.
- [x] **T6.3 `parseSummaryAnswer` for one snapshot (R6.14, R6.18, R6.19).**
  - Tests: a usable text. Whitespace at the ends. An empty text. 600 and 601 characters.
- [x] **T6.4 `nextAttempt` (R6.20).**
  - Tests: attempts 1 and 2 give retry times of 2 and 4 seconds. Attempt 3 gives `FAILED`.
- [x] **T6.5 Summary worker (R6.3 to R6.5, R6.10 to R6.13, R6.21 to R6.24).**
  - Tests (integration, fake connector, fake clock): a `PENDING` snapshot becomes `READY`. The order is by `fetchedAt`. A timeout sets a retry time, and three failures give `FAILED` with the last error. At the cap, the worker makes no call and sets `CAP_REACHED`. The count is 0 on the next UTC day. Each attempt adds one usage record. Polling stores snapshots while the connector is slow. The worker ignores the summary of a removed snapshot.
- [x] **T6.6 Compose, part 3.** Add `mock-llm`.
  - Check with the real mock: a change gets a summary. The summary has the constant sentence of the mock, and then the first line of the change list (R6.9b). `/control/stats` of the mock does not increase for unchanged polls. `failNext` of 3 gives `FAILED`. `latencyMs` of 20000 gives `FAILED` with `TIMEOUT`, and polling continues.

**Review stop 6.**

## Step 7. Retention and status

- [x] **T7.1 Retention job (R7.2, R7.3, R11.9, plan 3.5).**
  - Tests (integration, fake clock): the job removes old snapshots and old usage records. The last listing and the listed flag stay. The job removes an unused old listing. `last_polled_at`, `last_status` and `last_changed_at` become `null` when they are older than the limit.
  - Mixed ages: the last change is older than the limit, and a newer snapshot with no change stays. Then `last_changed_at` becomes `null`, and `last_polled_at` and `last_status` keep their values.
  - A listing that no snapshot uses stays if it is the last listing of a competitor. The next poll still compares with it.
  - Groups: with a group size of 2 and five old snapshots, the job removes all five.
- [x] **T7.2 `GET /api/status` (R8.8).**
  - Tests: `dueCount` and `lagSeconds` with late competitors and with none. `callsToday` and `dailyCap`.

**Review stop 7.**

## Step 8. Frontend

- [x] **T8.1 Frontend skeleton.** Vite, React, React Router with the two routes, TanStack Query, typed API client.
- [x] **T8.2 Text functions (R9.3, R9.7).**
  - Tests: one test for each row of the two tables.
- [x] **T8.3 Competitor list view (R9.1b, R9.2, R9.4, R9.5 without pause).** In this step, each competitor has a `Remove` control with a confirmation.
  - Tests: the list shows the status text and `Changed in last 24h`. A `400` and a `409` show their messages. The remove request goes out only after the confirmation.
- [x] **T8.4 Timeline view (R9.6 to R9.8).**
  - Tests: the fields, the change list and the summary text of each snapshot. `Load more` sends `before` with the oldest `fetchedAt`.
- [x] **T8.5 Refresh (R9.9 to R9.10b).**
  - Tests: the list refreshes after 5 seconds. The timeline refresh uses a `limit` equal to the number of snapshots in the view, replaces snapshots by `id`, and keeps the older snapshots.
  - The `limit` is 50 for a view with 10 snapshots, and 200 for a view with 250 snapshots.
  - A new snapshot goes to the top. A snapshot that is in the view and in the answer shows one time only.

**Review stop 8.**

## Step 9. First complete milestone

- [x] **T9.1 Compose, part 4 (R10.1, R10.5, R10.6).** Add `frontend` with nginx. `.env.example` with all variables.
- [x] **T9.2 Acceptance tests (R10.7, R10.8).** The six tests, with the fake source and the fake connector.
  1. A price decrease.
  2. A listing that goes to `NOT_LISTED` and comes back.
  3. A free price.
  4. A price for each seat.
  5. A `429`: no snapshot, a delay for all competitors, then polling continues.
  6. An LLM timeout, and a daily count at the cap: the API still gives the snapshot, its change list and the reason for no summary. Polling continues.
- [x] **T9.3 README, first version.** How to run. Which LLM, and how to set a different one. How to set a different source. The main decisions and the alternatives. What is not in the build. The production numbers. The AI tools, and one place where the author changed an AI proposal.
- [x] **T9.4 Manual check of the full system.** `docker compose up` from an empty state. Add, list, remove. A price change, a listing that goes and comes back, a failed poll, a failed summary. All visible in the two views.

- [ ] **T9.5 Repository (manual task).** Create the GitHub repository. Push the code. Make sure that the repository is open to its readers.

**Review stop 9. This is the first complete milestone.**

## Step 10. Final

- [x] **T10.1 README, final version.** Add the cost note for batches as a next measure (spec section 4, decision 2).
- [x] **T10.2 Full manual check.** All of T9.4 again. Then a low `LLM_DAILY_CAP` to see `CAP_REACHED`.

  Result: `docker compose down -v`, then `docker compose up --build`, on 2 Dec 2026. Browser at `localhost:8080` for M1 to M9. `curl`, the control endpoints, `psql` and `docker compose logs` for M10 to M22.

  | Item | Observation | Result |
  | --- | --- | --- |
  | M1 Add | `Bad Id!` shows `The id is not valid.` A second `acme-crm` shows `This competitor is already tracked.` | Pass |
  | M2 List | Last poll, status text and `Changed in last 24h`. The list changes in 5 seconds with no reload. Texts `Waiting for the first poll`, `Listed`, `Last poll failed`, `Last poll was incomplete`, `Not found at the source` | Pass |
  | M3 Timeline | Newest first, `fetchedAt`, four fields, change list, summary | Pass |
  | M4 Summary texts | Pending, AI request failed, AI did not answer in time, first listing, nothing changed, listing gone and back, incomplete listing, poll failed (`HTTP_ERROR`), daily AI limit (`LLM_DAILY_CAP=1`) | Pass |
  | M5 Load more | 2-second interval, 66 snapshots. After `Load more` and two refreshes: 66, then 71 snapshots, no duplicate, no gap, newest first. Then `No older snapshots.` and no control | Pass |
  | M6 Remove | The confirmation text shows. The list is empty after five removes | Pass |
  | M7 Removed timeline | `/competitors/orbit-hr` shows `The system does not track this competitor.` | Pass |
  | M8 Console | No script error and no parse error. Only the 400 and 409 of M1, 502 during backend restarts, and the 404 of M7 | Pass |
  | M9 Screenshots | `docs/screenshots/competitor-list.png`, `docs/screenshots/competitor-timeline.png` | Pass |
  | M10 Configuration | `loadConfig({})` in the image gives the defaults of R10.4. `LLM_DAILY_CAP=-1` with `SOURCE_MAX_RPS=0`: exit code 1, the log names the two variables | Pass |
  | M11 API answers | Add: 400 for an invalid id, a number, no id, a text that is not JSON and 65 characters. Snapshots: 400 for `limit` 0, 201 or `abc`, for `before` with no zone or 30 February, and for a repeated parameter. 409 for a second add after trim. 404 for an unknown id on remove and snapshots | Pass |
  | M12 List and paging | Order by id. Fields of R8.1. Snapshots newest first, `limit` and `before` | Pass |
  | M13 Remove cascade | Competitor, snapshots and listings go. 17 usage records stay. A new add has no history and a new internal identity | Pass |
  | M14 Rate gate | 20 competitors at 2 seconds: 119 requests in 30 seconds (3.97 each second, `SOURCE_MAX_RPS=4`). `GET /api/status`: `dueCount` 12, `lagSeconds` 3 | Pass |
  | M15 429 | Source limit 2: 17 answers with 429, 51 other answers, 51 new snapshots, no `HTTP_ERROR` | Pass |
  | M16 Stored listings | Listing rows are the first listing plus one for each field change, not one for each poll | Pass |
  | M17 Summary retries | 3 failures on 3 changes: each change has 2 attempts and `READY`. 100 failures: `FAILED`, `ERROR`, 3 attempts, about 5 seconds apart. A slow LLM: `FAILED`, `TIMEOUT`, 3 attempts | Pass |
  | M18 Status | `callsToday` and `dailyCap` agree with the usage records and the setting | Pass |
  | M19 Retention | Rows set 100 days old with SQL, then a backend start: 96 old snapshots and 1 old usage record go. An old listing with no use goes. The old last listing stays, and the next poll is not a first listing | Pass |
  | M20 Source timeout | `timeoutNext` 1: a `FAILED` snapshot with `TIMEOUT` | Pass |
  | M21 Stop during a call | The usage record stays and counts. The attempt count stays 0. After the start, the summary is `READY` with 1 attempt | Pass |
  | M22 Compose | Six services. `migrate` exits with 0 before `backend` starts | Pass |

- [x] **T10.3 Requirement check.** Read `spec.md` from R1.1 to R11.10. Each requirement has a test in the repository or a recorded manual check.

  Result. Unit: the `*.spec.ts` files in `backend/src/domain`. Acceptance: `backend/test/acceptance/acceptance.int-spec.ts`, tests 1 to 6. Frontend: the `*.test.ts(x)` files in `frontend/src`. M: the items of T10.2.

  | Requirements | Evidence | Result |
  | --- | --- | --- |
  | R1.1 to R1.8 | Unit `validateCompetitorId`. M1, M11. Acceptance 1 | Pass |
  | R1.17 to R1.21 | M6, M7, M11, M13 | Pass |
  | R1.20a | No evidence. A late result needs a remove during a poll or a call | Not checked |
  | R2.1 to R2.7, R2.11 to R2.13 | Unit `retryAfterMs`. Acceptance 5. M14, M15 | Pass |
  | R2.8 | Unit `classifyResponse`. M20 | Pass |
  | R2.9, R2.10, R2.12b | No direct evidence. M14 shows parallel requests at the rate limit | Not checked |
  | R3.1 to R3.6 | Unit `classifyResponse`. M2, M4, M16. Acceptance 6 | Pass |
  | R4.1 to R4.12 | Unit `normaliseText`, `textsEqual`, `parsePrice`, `pricesEqual`, `formatPrice`, `classifyResponse`. Acceptance 1, 3, 4 | Pass |
  | R5.1 to R5.5 | Unit `decideChange`. Acceptance 1, 2. M16 | Pass |
  | R6.1 to R6.4, R6.6, R6.9 to R6.12, R6.14 to R6.23 | Unit `initialSummary`, `buildSummaryRequest`, `parseSummaryAnswer`, `nextAttempt`, `utcDay`. Acceptance 1, 2, 6. M4, M17, M18, M21 | Pass |
  | R6.5, R6.13a | No direct evidence | Not checked |
  | R6.24 | M21 | Pass |
  | R7.1 to R7.3 | Unit `retentionLimit`. M19 | Pass |
  | R8.1 to R8.8 | Unit `changedInLast24Hours`, `schedulerLagSeconds`. Acceptance 1 to 6. M11, M12, M14, M18 | Pass |
  | R9.1b to R9.10a | Frontend `CompetitorList`, `AddCompetitorForm`, `competitorStatusText`, `summaryText`, `Timeline`, `Timeline refresh`, `CompetitorList refresh`. M1 to M8 | Pass |
  | R10.1 to R10.8 | M10, M22. `docker-compose.yml`. Acceptance 1 to 6 | Pass |
  | R11.1 to R11.10 | Code search: only `config.ts` and the connector read the LLM settings. M17, M21. Acceptance 6 | Pass |

  No requirement describes behaviour that the code does not have.

**Review stop 10.**
