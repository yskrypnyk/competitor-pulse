# CompetitorPulse: tasks

Status: draft for review. Date: 1 Dec 2026.

This file divides `plan.md` into tasks. The requirement ids refer to `spec.md`.

## Rules for each task

1. Write the tests first. Run them and see them fail.
2. Write the code until the tests are green.
3. Run the full test suite, the type check and the linter. All three are green before the task is complete.
4. Set the box of the task to `[x]`.

Each step ends with a **review stop**. Work on the next step starts only after the review of the step.

Version control is a manual task. Each review stop is a suitable point for a commit.

## Step 1. Skeleton, configuration, database

- [x] **T1.1 Workspace.** pnpm workspace with `backend` and `frontend`. TypeScript strict mode. ESLint and Prettier. Copy the provided source to `listing-source/` and the provided mock LLM to `mock-llm/` with no changes.
- [x] **T1.2 Backend skeleton.** NestJS application with `GET /api/health`. Jest configuration for unit tests and for integration tests.
  - Test: `GET /api/health` answers `200`.
- [x] **T1.3 Configuration schema (R10.4, R10.4a, R2.1c, R6.8).**
  - Tests: each default value. `QUIET_POLL_INTERVAL_SECONDS` takes the value of `POLL_INTERVAL_SECONDS` if it is not set. `LLM_BATCH_SIZE` of 0 and of 6 are not valid. `SOURCE_MAX_RPS` accepts `4.5`. An invalid value gives an error that names the variable.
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
  - Tests (integration): `201` with `{ id }`. `400` for an invalid id. `409` for a second add. The new row has state `ACTIVE`, a due time equal to its creation time, and a new internal identity.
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

- [ ] **T6.1 LLM connector (R11.1 to R11.9).**
  - Tests (integration, small fake HTTP server): a `200` answer gives the text. A timeout, a `500`, and a content that is not a string give the three errors. One usage record for each call, written before the request, with `result`, `itemCount`, `durationMs` and the token counts.
- [ ] **T6.2 `buildSummaryRequest` for batch size 1 (R6.9 to R6.9b).**
  - Tests: the user text starts with the change list, one line for each entry. The instructions are in the system text only.
- [ ] **T6.3 `parseSummaryAnswer` for batch size 1 (R6.14, R6.18, R6.19).**
  - Tests: a usable text. Whitespace at the ends. An empty text. 600 and 601 characters.
- [ ] **T6.4 `nextAttempt` (R6.20).**
  - Tests: attempts 1 and 2 give retry times of 2 and 4 seconds. Attempt 3 gives `FAILED`.
- [ ] **T6.5 Summary worker (R6.3 to R6.5, R6.10 to R6.13, R6.21 to R6.24).** In this step, `CAP_REACHED` is final.
  - Tests (integration, fake connector, fake clock): a `PENDING` snapshot becomes `READY`. The order is by `fetchedAt`. A timeout sets a retry time, and three failures give `FAILED` with the last error. At the cap, the worker makes no call and sets `CAP_REACHED`. The count is 0 on the next UTC day. Each attempt adds one usage record. Polling stores snapshots while the connector is slow. The worker ignores the summary of a removed snapshot.
- [ ] **T6.6 Compose, part 3.** Add `mock-llm`.
  - Check with the real mock: a change gets a summary. The summary has the constant sentence of the mock, and then the first line of the change list (R6.9b). `/control/stats` of the mock does not increase for unchanged polls. `failNext` of 3 gives `FAILED`. `latencyMs` of 20000 gives `FAILED` with `TIMEOUT`, and polling continues.

**Review stop 6.**

## Step 7. Retention and status

- [ ] **T7.1 Retention job (R7.2, R7.3, R11.9, plan 3.5).**
  - Tests (integration, fake clock): the job removes old snapshots and old usage records. The last listing and the listed flag stay. The job removes an unused old listing. `last_polled_at`, `last_status` and `last_changed_at` become `null` when they are older than the limit.
  - Mixed ages: the last change is older than the limit, and a newer snapshot with no change stays. Then `last_changed_at` becomes `null`, and `last_polled_at` and `last_status` keep their values.
  - A listing that no snapshot uses stays if it is the last listing of a competitor. The next poll still compares with it.
  - Groups: with a group size of 2 and five old snapshots, the job removes all five.
- [ ] **T7.2 `GET /api/status` (R8.8).**
  - Tests: `dueCount` and `lagSeconds` with late competitors and with none. `callsToday` and `dailyCap`.

**Review stop 7.**

## Step 8. Frontend

- [ ] **T8.1 Frontend skeleton.** Vite, React, React Router with the two routes, TanStack Query, typed API client.
- [ ] **T8.2 Text functions (R9.3, R9.7).**
  - Tests: one test for each row of the two tables.
- [ ] **T8.3 Competitor list view (R9.1b, R9.2, R9.4, R9.5 without pause).** In this step, each competitor has a `Remove` control with a confirmation.
  - Tests: the list shows the status text and `Changed in last 24h`. A `400` and a `409` show their messages. The remove request goes out only after the confirmation.
- [ ] **T8.4 Timeline view (R9.6 to R9.8).**
  - Tests: the fields, the change list and the summary text of each snapshot. `Load more` sends `before` with the oldest `fetchedAt`.
- [ ] **T8.5 Refresh (R9.9 to R9.10b).**
  - Tests: the list refreshes after 5 seconds. The timeline refresh uses a `limit` equal to the number of snapshots in the view, replaces snapshots by `id`, and keeps the older snapshots.
  - The `limit` is 50 for a view with 10 snapshots, and 200 for a view with 250 snapshots.
  - A new snapshot goes to the top. A snapshot that is in the view and in the answer shows one time only.

**Review stop 8.**

## Step 9. First complete milestone

- [ ] **T9.1 Compose, part 4 (R10.1, R10.5, R10.6).** Add `frontend` with nginx. `.env.example` with all variables.
- [ ] **T9.2 Acceptance tests (R10.7, R10.8).** The six tests, with the fake source and the fake connector.
  1. A price decrease.
  2. A listing that goes to `NOT_LISTED` and comes back.
  3. A free price.
  4. A price for each seat.
  5. A `429`: no snapshot, a delay for all competitors, then polling continues.
  6. An LLM timeout, and a daily count at the cap: the API still gives the snapshot, its change list and the reason for no summary. Polling continues.
- [ ] **T9.3 README, first version.** How to run. Which LLM, and how to set a different one. How to set a different source. The main decisions and the alternatives. What is not in the build. The production numbers. The AI tools, and one place where the author changed an AI proposal.
- [ ] **T9.4 Manual check of the full system.** `docker compose up` from an empty state. Add, list, remove. A price change, a listing that goes and comes back, a failed poll, a failed summary. All visible in the two views.

- [ ] **T9.5 Repository (manual task).** Create the GitHub repository. Push the code. Make sure that the repository is open to its readers.

**Review stop 9. This is the first complete milestone.**

## Step 10. Pause and resume

- [ ] **T10.1 `PATCH /api/competitors/:id` (R1.9 to R1.16, R1.22, R8.4a, R8.4b).**
  - Tests: pause and resume. The same state again gives `200`. An invalid body gives `400`. An unknown id gives `404`. A paused competitor gets no poll. A poll in progress at the pause stores its snapshot. A resume sets the due time to the request time. A resume during a poll: the due time from the end of the poll wins. A change during the pause is in the first snapshot after the resume. An add of a paused id gives `409`.
- [ ] **T10.2 State filter in the API (R8.1a).**
  - Tests: `ACTIVE`, `PAUSED`, no parameter, an invalid value.
- [ ] **T10.3 Frontend (R9.1, R9.1a, R9.3, R9.5, R9.5a).**
  - Tests: the filter with its default `Active`. The status text `Paused`. An `ACTIVE` competitor has `Pause` and no `Remove`. A `PAUSED` competitor has `Resume` and `Remove`.

**Review stop 10.**

## Step 11. Summaries that wait at the cap

- [ ] **T11.1 `CAP_REACHED` waits, `CAP_EXPIRED` (R6.4a, R6.4b, R6.6, R6.6a, R6.11, R6.22).**
  - Tests (fake clock): at the cap, snapshots become `CAP_REACHED` and polling continues. On the next UTC day, new `PENDING` snapshots are first, then `CAP_REACHED` snapshots, newest first. A `CAP_REACHED` snapshot keeps its attempt count. After `LLM_CAP_WAIT_HOURS`, it becomes `CAP_EXPIRED`. Waiting snapshots stay after a restart.
- [ ] **T11.2 Frontend texts for the two statuses (R9.7).**

**Review stop 11.**

## Step 12. Quiet competitors

- [ ] **T12.1 `isQuiet` and the poll interval (R2.1a to R2.1c).**
  - Tests: a new competitor is not quiet. A competitor with a change 23 hours before is not quiet. A competitor with no change for 25 hours is quiet and gets the long interval. A change makes it not quiet at the same poll. With no `QUIET_POLL_INTERVAL_SECONDS`, the two intervals are equal.

**Review stop 12.**

## Step 13. Batches

- [ ] **T13.1 `buildSummaryRequest` for a batch (R6.9, R6.15).**
  - Tests: the request has each snapshot id, competitor id and change list. The system text asks for the JSON format.
- [ ] **T13.2 `parseSummaryAnswer` for a batch (R6.16 to R6.19, R11.11).**
  - Tests: valid JSON. JSON in a Markdown code block. Text that is not JSON. A missing entry. Two entries for one snapshot. An entry for an unknown snapshot. One summary that is too long.
- [ ] **T13.3 Summary worker with batches (R6.6, R6.7, R6.13, R6.20).**
  - Tests: with size 5 and seven ready snapshots, the calls have 5 and 2 snapshots. One ready snapshot gives a batch of one, with no wait. A timeout fails the attempt of each snapshot in the batch. A missing entry fails one snapshot only, and it goes into a later batch. One batch adds one usage record with the correct `itemCount`.

**Review stop 13.**

## Step 14. Final

- [ ] **T14.1 README, final version.** Add pause and resume, waiting at the cap, quiet competitors and batches. Add the cost note for batches (spec section 4, decision 2).
- [ ] **T14.2 Full manual check.** All of T9.4 again. Then pause and resume, the filter, and a low `LLM_DAILY_CAP` to see `CAP_REACHED`.
- [ ] **T14.3 Requirement check.** Read `spec.md` from R1.1 to R11.11. Each requirement has a test or a recorded manual check.

**Review stop 14.**
