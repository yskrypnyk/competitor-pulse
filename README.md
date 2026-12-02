# CompetitorPulse

CompetitorPulse tracks the product listings of competitors. The backend polls each listing from a listing source on a schedule and stores the result of each poll as a snapshot. It decides if a poll shows a change that matters, and it asks an LLM to explain each change in plain English. A small React frontend shows the tracked competitors and the timeline of each one.

The requirements are in [`specs/spec.md`](specs/spec.md), the design is in [`specs/plan.md`](specs/plan.md), and the order of work is in [`specs/tasks.md`](specs/tasks.md). Requirement ids such as `R2.4` refer to `specs/spec.md`.

## How to run it

You need Docker with Docker Compose.

```bash
docker compose up --build
```

This starts six services: the database, the migrations, the backend, the frontend, the provided listing source and the provided mock LLM. The migrations run before the backend starts.

The root package has two scripts for the same command. `pnpm run up` starts all services in the background. `pnpm down` stops and removes the containers, and keeps the database volume. Use `pnpm run up`, not `pnpm up`, because `pnpm up` is the pnpm update command.

| What | Address |
| --- | --- |
| Frontend | <http://localhost:8080> |
| API | <http://localhost:3000/api> (also <http://localhost:8080/api>) |
| Source control | <http://localhost:4002/control/stats> |
| Mock LLM control | <http://localhost:4001/control/stats> |

To add a competitor, open the frontend and type an id, for example `acme-crm`. Or use the API:

```bash
curl -X POST localhost:3000/api/competitors -H 'content-type: application/json' -d '{"id":"acme-crm"}'
```

The first poll starts at once. The poll interval in Compose is 60 seconds.

To see a change, move the competitor to its next version at the source. The next poll shows the change and its change list. The summary follows a few seconds later.

```bash
curl -X POST localhost:4002/control/advance -d '{"id":"acme-crm","steps":2}'
```

Other useful controls: `POST localhost:4002/control/configure` with `{"failNext":3}` makes the next source requests fail. `POST localhost:4001/control/configure` with `{"failNext":3}` or `{"latencyMs":20000}` makes the next LLM calls fail or time out. See [`listing-source/README.md`](listing-source/README.md) and [`mock-llm/mock-llm-server.py`](mock-llm/mock-llm-server.py).

The configuration is in [`.env.example`](.env.example). Copy it to `.env` and change a value. An invalid value stops the backend, and `docker compose logs backend` names the variable.

### API

| Request | Answer |
| --- | --- |
| `GET /api/competitors` | The tracked competitors, with the last poll, the last status and `changedInLast24h`. |
| `POST /api/competitors` with `{ "id": string }` | `201`, or `400` for an invalid id, or `409` for an id that is already tracked. |
| `DELETE /api/competitors/:id` | `204`, or `404`. |
| `GET /api/competitors/:id/snapshots?limit=&before=` | The snapshots, newest first. Pages with `limit` (1 to 200, default 50) and `before`. |
| `GET /api/competitors/:id/recent-changes` | The changes of the last 24 hours: for each field, the value 24 hours ago, the value now and the number of changes. |
| `GET /api/status` | The due competitors and the lag of the scheduler, and the LLM calls of the day. |

Each snapshot has the listing fields, `changed`, the change list, and `summary` with `summaryStatus` and `summaryError`. Thus the frontend can tell why a snapshot has no summary (R8, R9.7).

### Tests

The tests need Node.js from [`.nvmrc`](.nvmrc), pnpm, and Docker for Testcontainers.

```bash
pnpm install
pnpm run lint
pnpm run typecheck
pnpm --filter backend run test:unit
pnpm --filter backend run test:int
pnpm --filter frontend run test
```

- `test:unit` runs the unit tests of the rules in `backend/src/domain`. The tables of the spec are table-driven tests.
- `test:int` runs the six acceptance tests of R10.8 in `backend/test/acceptance`. They start the full backend with a real PostgreSQL in a container, a fake source, a fake LLM connector and a fake clock. They have their own fixtures.
- The frontend tests cover the status texts, the summary texts, the forms and the refresh.
- The repository has no other automated tests. A manual check with Compose covers the other behaviour.

## Which LLM

The default is the provided mock LLM. It needs no key and no account.

With the mock, a summary is not a real summary. The mock answers with a constant sentence and the first 160 characters of the request. The request starts with the change list, so the summary shows the constant sentence and the start of the change list.

The LLM connector uses the OpenAI Chat Completions format. To use a different LLM, set three variables in `.env`:

| LLM | `LLM_BASE_URL` | `LLM_API_KEY` | `LLM_MODEL` |
| --- | --- | --- | --- |
| Provided mock (default) | `http://mock-llm:4001/v1` | `mock` | `mock-llm` |
| OpenAI | `https://api.openai.com/v1` | your key | a model id of that provider |
| Ollama on the host | `http://host.docker.internal:11434/v1` | any text | a model id on that Ollama server |

No other code reads these values (R11.3).

## A different source

Set `SOURCE_BASE_URL` in `.env`, for example `SOURCE_BASE_URL=http://host.docker.internal:5002`. The backend gets listings only with `GET /listings/:id` at that address. It does not read the files of the provided source.

## Main decisions

### What counts as a change

- The backend reads only `title`, `tagline`, `price` and `description`. It ignores all other fields and their order (R4.1).
- The backend normalises each text: it decodes HTML entities, makes each run of whitespace one space, and removes the spaces at the ends (R4.2).
- The backend parses a price into a typed value: amount in cents, currency and billing period. Thus `$29/mo`, `$29.00/mo` and `USD 29 per month` are the same price. Two forms of a free price are also the same (R4.3 to R4.10).
- The backend compares texts without the difference between uppercase and lowercase (R4.9).
- The backend compares a poll with the last complete listing, not with the snapshot before it. An incomplete or failed poll does not change the last listing, so a fault of the source does not make a false change (R5.1, R5.2).
- A listing that goes away (`404`) and comes back is a change of availability. It gets a constant sentence and needs no LLM call (R6.1, R6.2).
- Considered instead: comparing the raw answer, or comparing prices as normalised text. The raw answer has noise fields that change on each request. Text comparison sees a different format of the same price as a change.

### Unknown ids

The add request does not ask the source. The backend accepts each valid id, and the first poll shows `NOT_LISTED` if the source does not know it. A `404` can mean that the id does not exist. It can also mean that the listing is not available at this time. Thus the backend cannot refuse an id with certainty (R1.7).

### The rate limit

- One rate gate starts the requests to the source a minimum of `1 / SOURCE_MAX_RPS` seconds apart, for all competitors together (R2.4). The default is 4 requests each second, below the limit of 5.
- A `429` closes the gate for the `Retry-After` time. The `429` makes no snapshot, and the due time does not change, so the scheduler polls the same competitor first after the wait (R2.5 to R2.7).
- All competitors have the same poll interval, `POLL_INTERVAL_SECONDS`. The database holds one due time for each competitor and is the queue. The scheduler polls competitors in the order of their due times. If it cannot poll all competitors in one interval, the polls start late and in order. It skips no competitor (R2.3, R2.12).
- A slow request does not delay the other polls. Each competitor has a maximum of one poll in progress (R2.9, R2.10).
- Considered instead: a queue with Redis. The database already holds the due times, so Redis adds one more service for no gain at this size.

### The LLM

- The snapshot is stored first, in the poll transaction. The summary work runs later in the background, so a problem with the LLM never loses a poll result (R3.6, R6.3).
- A failed attempt gets a retry time 2 seconds later, then 4 seconds later. The worker looks for ready snapshots a minimum of one time each 5 seconds. Thus a retry can start up to 5 seconds after its retry time. After 3 attempts the summary is `FAILED` with its reason: `TIMEOUT`, `ERROR` or `INVALID_RESPONSE` (R6.3a, R6.12, R6.20).
- Each LLM call stores a usage record before its request. The daily cap counts the usage records of the UTC day, so a call that did not end still counts (R6.10, R11.7). At the cap, the backend makes no call, and the snapshot gets `CAP_REACHED` and keeps it. Polling continues (R6.11, R6.11a).
- Each LLM call is for one snapshot. One change is one call.
- The change list is stored with each snapshot. If there is no summary, the user can still read the change.
- The frontend shows a text for each reason why a snapshot has no summary (R9.7).
- Considered instead: a call in the poll itself. Then a slow or failed LLM would delay or lose polls.

### The history

- Each poll stores one snapshot, also a poll with no change and a poll that failed (R7.1).
- The listing text is stored one time in a `listings` table. Snapshots with no change refer to the same row (spec section 4, decision 3).
- When the backend starts, and then one time each hour, a job removes snapshots and usage records older than `RETENTION_DAYS` (90). It removes rows in groups of a limited size. It keeps the last listing of each competitor, so the next poll still compares with it (R7.2, R7.3).

### The structure

- The backend has four layers: `api`, `app`, `domain` and `infra`. A lint rule checks the imports between them (plan section 2.2).
- Each rule that decides something is a pure function in `domain`, with a unit test.
- Database access is plain query functions with the signature `fn(services: { knex }, params)`, with no repository classes. A transaction is one more `knex` value. Each table has one file of query functions in `backend/src/infra/data/knex/dal`.
- The clock and the LLM connector are interfaces, so tests replace them with fakes. Tests of the source client use a fake source server.

## The production numbers

The brief gives four numbers that do not fit together (spec section 4).

| Need | Limit | Answer |
| --- | --- | --- |
| 6,000 competitors each 15 minutes is 6.7 requests each second. | The source permits 5 requests each second. | One full round takes 25 minutes at the default of 4 requests each second. The polls start late and in order, and `GET /api/status` shows the lag. For a production build, the author proposed a longer interval for quiet competitors, which have no change in the last 24 hours. 1,500 active competitors at 15 minutes and 4,500 quiet competitors at 30 minutes need 1,500 / 900 + 4,500 / 1,800 = 1.7 + 2.5 = 4.2 requests each second. This is less than the source limit of 5. It needs `SOURCE_MAX_RPS=4.5`. |
| Up to 576,000 polls each day, and each one can be a change. | 2,000 LLM calls each day. | Availability changes use no call. The change list shows each change without the LLM. At the cap, polling continues, and the snapshot shows why it has no summary. For a production build, the author proposed to use batches: more than one change in one call, with a JSON answer. Then 2,000 calls give 2,000 × batch size summaries each day, for example 10,000 with a batch size of 5. One failed call then fails all snapshots of its batch, and a batch costs more tokens than one change. |
| 90 days of history for each poll. | No limit. | 6,000 × 96 × 90 is 52 million snapshots. The listing text is stored one time. Indexes support the timeline pages, and the retention job removes old rows in groups. Monthly partitions are the next step at a larger size. |

## Not in this build

- Authentication, and more than one user.
- More than one backend process. The rate gate and the polls in progress are in the memory of one process.
- Pause and resume of a competitor, and a state filter. The remove request removes a competitor and its history at once.
- A longer poll interval for quiet competitors.
- Batches: more than one change in one LLM call.
- A wait for a later day for `CAP_REACHED` snapshots.
- A source with a rate limit for each id.
- Detection of a change in uppercase and lowercase only.
- Currencies whose smallest unit is not 1/100, and prices with no billing period.
- A second try for a `FAILED` or `CAP_REACHED` summary.
- Protection of the daily cap while the LLM fails. Each failed attempt counts as one call. Thus an LLM that fails quickly can use the full cap in a short time, and the later changes of that day get `CAP_REACHED`. The next measure is a pause of the summary work after a number of failed calls in sequence.
- A design system, themes and a dark mode for the frontend. The frontend has one plain stylesheet that makes the two views easy to read.

The full list is in spec section 5.

## AI tools

Claude Code was used for the specification, the plan, the tasks and the code. The author directed the work and reviewed each part before the next part started.

How the author worked with the AI:

- **Spec first.** The requirements, the design and the tasks are in `specs/`. The author read each document, asked for changes and approved it before the code started. The specification had three review rounds.
- **Test first.** For each task, the test was written before its code. The repository keeps the tests of the rules, the acceptance tests and the frontend tests.
- **A review after each step.** The work had small steps. After each step, the checks ran again and the author reviewed the result. The next step started only after the author approved it.
- **A second review of the full code.** After the first complete version, the author asked for an independent review of the code. The author then removed the parts that the brief does not need.

Decisions that came from the author, not from the AI:

- **The production numbers.** The author proposed the two measures in "The production numbers": a longer poll interval for quiet competitors, and batches of changes in one LLM call.
- **Typed prices.** The AI proposed to parse a price and store it as one text in a standard format. The author chose typed fields: an amount in cents, a currency and a period type, with the original text stored beside them.
- **Database access.** The AI proposed repository interfaces and classes. The author replaced them with plain query functions `fn(services: { knex }, params)`.
- **The LLM connector.** The author asked for one connector module with the address, the key and the model in the configuration. Thus a different LLM needs no code change.

One place where the author changed what the AI proposed:

- The AI built ahead of the brief. It added settings and code paths for four features that the brief does not ask for. These were a pause state, a longer poll interval for quiet competitors, LLM batches, and a wait at the daily cap. Three of these settings had no effect, and one stopped the summaries for each value other than 1. The author reviewed the code, removed these parts, and moved the answers to the production numbers into this README. The same review merged small files and replaced hand-written frontend code with library functions.
