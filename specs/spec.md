# CompetitorPulse: specification

Status: draft for review. Date: 1 Dec 2026.

This file states what the system does. The file `plan.md` states the design of the system.

The order of work is `spec.md`, then `plan.md`, then `tasks.md`, then code. The test of each task comes before its code.

Each requirement has an id, for example `R3.2`. Tests and tasks refer to these ids.

The requirements use Simplified Technical English. Each term in section 2 has one meaning in this file.

## 1. Purpose

A product manager tracks the product listings of competitors. The system does four things:

1. It polls each listing on a schedule.
2. It stores the result of each poll.
3. It decides if a poll shows a change.
4. It asks an LLM to explain each change in plain English.

The system has one user. The system has no authentication.

## 2. Terms

| Term | Meaning |
| --- | --- |
| System | The CompetitorPulse backend and frontend. |
| User | The one person who uses the system. |
| Source | The provided listing service. The system reads it with `GET /listings/:id`. |
| Competitor | An id that the user tracks, for example `acme-crm`. |
| Internal identity | A value that the system gives to each competitor when the user adds it. The system never uses the same value again. |
| Listing | Four fields: `title`, `tagline`, `price`, `description`. |
| Present field | A listing field whose value is a string with one or more characters after normalisation (R4.2). |
| Poll | One request to the source for one competitor that ends with a snapshot. A request that gets `429` is not a poll (R2.7). |
| Snapshot | The stored result of one poll. |
| Last listing | The most recent listing with four present fields that the system stored for a competitor. The value is `none` before the first one. |
| Listed flag | `true` or `false` for each competitor. It records if the source had the listing at the last `OK` or `NOT_LISTED` poll. |
| Change | A poll result that sets `changed` to `true` (R5). |
| Change list | The list of `{ field, from, to }` entries that a snapshot stores. |
| Summary | The text that explains a change. |
| Summary work | The background work that writes the summaries of `PENDING` snapshots. |
| LLM call | One HTTP request to the LLM. |
| Due time | The time at which a competitor is ready for its next poll. |
| Quiet competitor | A competitor that agrees with the two conditions in R2.1a. |
| Batch | The group of 1 to 5 snapshots that one LLM call summarises. |
| Attempt | For one snapshot: one LLM call whose batch contains that snapshot. |
| State | `ACTIVE` or `PAUSED` for each competitor. The system polls only `ACTIVE` competitors. |
| Price detail | The typed form of a price: `originalText`, `amountCents`, `currency`, `period` (R4.3). |

All times in the API are ISO 8601 in UTC.

## 3. Requirements

### R1. Tracking

- **R1.1** The user can add a competitor. The request sends one id.
- **R1.2** The system removes whitespace from the start and the end of the id.
- **R1.3** An id is valid if it matches `^[a-z0-9][a-z0-9._-]{0,63}$`. The system does not change uppercase letters to lowercase.
- **R1.4** If the id is not valid, the system answers `400`. The system stores nothing.
- **R1.5** If the system already tracks the id, the system answers `409`.
- **R1.6** If the id is valid and new, the system stores the competitor. The system answers `201`.
- **R1.7** The system sends no request to the source during the add request. The system accepts an id that the source does not know.
- **R1.8** The due time of a new competitor is its creation time. Thus the first poll starts as soon as R2.3 and R2.4 permit.
- **R1.9** Each competitor has a `state`. The value is `ACTIVE` or `PAUSED`. The state of a new competitor is `ACTIVE`.
- **R1.10** The user can pause an `ACTIVE` competitor. The system sets the state to `PAUSED`. The system keeps the snapshots, the last listing and the listed flag.
- **R1.11** The system starts no poll for a `PAUSED` competitor.
- **R1.12** A poll that is in progress at the time of the pause continues. The system stores its snapshot.
- **R1.13** Summary work continues for the `PENDING` snapshots of a `PAUSED` competitor.
- **R1.14** R7.2 applies to `ACTIVE` competitors and to `PAUSED` competitors.
- **R1.15** The user can resume a `PAUSED` competitor. The system sets the state to `ACTIVE`. The system sets the due time to the time of the request.
- **R1.15a** If a poll of that competitor is in progress at the time of the resume, R2.1 applies when the poll ends. Thus the due time from R2.1 replaces the due time from R1.15.
- **R1.16** After a resume, R5.1 uses the stored last listing and the stored listed flag. Thus the first poll reports a change that occurred during the pause.
- **R1.17** The user can remove a competitor. The API accepts the remove request for an `ACTIVE` competitor and for a `PAUSED` competitor.
- **R1.18** On a remove request, the system removes the competitor, its snapshots and its summary work. The system answers `204`.
- **R1.19** If the system does not track the id, the remove request answers `404`.
- **R1.20** Each poll and each snapshot belongs to the internal identity of a competitor, not to its id.
- **R1.20a** If a poll result arrives for an internal identity that the system removed, the system does not store the result. If an LLM answer has a summary for a removed snapshot, the system ignores that summary.
- **R1.21** If the user adds a removed id again, the system creates a new competitor with a new internal identity and no snapshots. Thus a late poll result of the removed competitor does not go to the new competitor.
- **R1.22** R1.5 applies to a `PAUSED` competitor. The add request does not change its state.

Reason for R1.7: A `404` from the source has two possible meanings. The id does not exist, or the listing is not available at this time. The source is also slow and not reliable.

Reason for R1.17: The brief specifies `DELETE /api/competitors/:id -> 204`. Thus the API does not refuse the request for an `ACTIVE` competitor. The frontend makes the remove a second step after the pause (R9.5).

### R2. Polling

- **R2.1** When a poll ends with a snapshot, the system sets the due time. The new due time is the start time of that poll plus the poll interval of the competitor.
- **R2.1a** A competitor is a quiet competitor if these two conditions are true at the time the system sets the due time:
  1. Its `createdAt` is more than `QUIET_AFTER_HOURS` hours before that time.
  2. It has no snapshot with `changed: true` in the last `QUIET_AFTER_HOURS` hours. This condition includes the snapshot of the poll that ended.
- **R2.1b** The poll interval of a quiet competitor is `QUIET_POLL_INTERVAL_SECONDS`. The poll interval of all other competitors is `POLL_INTERVAL_SECONDS`.
- **R2.1c** If `QUIET_POLL_INTERVAL_SECONDS` is not set, its value is the value of `POLL_INTERVAL_SECONDS`. Thus, by default, all competitors have the same poll interval.
- **R2.2** A competitor is due when its state is `ACTIVE` and its due time is not later than the current time.
- **R2.3** The system polls due competitors in the order of their due times. The earliest due time is first.
- **R2.4** The system starts requests to the source a minimum of `1 / SOURCE_MAX_RPS` seconds apart. This limit applies to all competitors together.
- **R2.5** When the source answers `429`, the system starts no new request to the source for the `Retry-After` time. Requests that are in progress continue.
- **R2.6** If the `Retry-After` header is missing or is not a positive number, the wait time is 1 second.
- **R2.7** A `429` answer does not make a snapshot. The due time does not change. Thus the system polls the competitor again after the wait time. There is no limit on the number of these repeats.
- **R2.8** If a request gets no complete answer in `SOURCE_TIMEOUT_MS`, the system stops the request. The poll result is `FAILED` with error `TIMEOUT`.
- **R2.9** A request that is in progress does not delay the start of other polls.
- **R2.10** The system has a maximum of one poll in progress for each competitor.
- **R2.11** The system does not repeat an `INCOMPLETE` or `FAILED` poll before the next due time.
- **R2.12** If the system cannot poll all competitors in one interval, the polls start late. The order in R2.3 still applies. The system does not skip a competitor.
- **R2.12a** A competitor has one due time. Thus a late competitor has one poll that waits. The system does not add a poll for each interval that passed.
- **R2.12b** If an error that R3.2 does not name stops a poll, the system stores no snapshot. The system sets the due time as in R2.1. Thus one competitor with an error does not stop the polls of the other competitors.
- **R2.13** The system reads the source address from `SOURCE_BASE_URL`. The system gets listings only through HTTP requests to that address.

### R3. Poll results

Facts about the provided source, from its README and its code:

- The fixture file holds each price as an object. The HTTP answer has the price as one string, for example `$29/mo` or `USD 29 per month`.
- A delisted fixture entry gives the HTTP status `404`.
- The system reads only the HTTP answers. It does not read the fixture file (R2.13).

- **R3.1** Each poll stores one snapshot. The snapshot has one status from this table.

| `status` | Condition | Listing fields in the snapshot |
| --- | --- | --- |
| `OK` | Status `200`, the body is a JSON object, and the four fields are present fields. | The normalised values (R4). |
| `INCOMPLETE` | Status `200`, the body is a JSON object, and one or more fields are not present fields. | Present fields contain their normalised values. Other fields are `null`. |
| `NOT_LISTED` | Status `404`. | All `null`. |
| `FAILED` | All other results. | All `null`. |

- **R3.2** A `FAILED` snapshot has one `error` value from this table. For other statuses, `error` is `null`.

| `error` | Condition |
| --- | --- |
| `TIMEOUT` | No complete answer in `SOURCE_TIMEOUT_MS`. |
| `NETWORK` | The connection failed or closed before the answer was complete. |
| `HTTP_ERROR` | The status is not `200`, `404` or `429`. |
| `INVALID_BODY` | The status is `200` and the body is not a JSON object. |

- **R3.3** The `fetchedAt` value of a snapshot is the start time of its request.
- **R3.4** An `INCOMPLETE` or `FAILED` snapshot has `changed: false` and an empty change list.
- **R3.5** An `INCOMPLETE` or `FAILED` poll does not change the last listing or the listed flag.
- **R3.6** The system stores the snapshot before the summary work starts. A failure in the summary work does not remove the snapshot or change its listing fields.

### R4. Normalisation

- **R4.1** The system reads only `title`, `tagline`, `price` and `description` from the source answer. The system ignores all other fields and the order of the fields.
- **R4.2** For each of the four fields, the system does these steps in order:
  1. If the value is not a string, the field is not a present field.
  2. Decode HTML entities, for example `&amp;` and `&nbsp;`.
  3. Replace each sequence of whitespace characters with one space. A no-break space is a whitespace character.
  4. Remove the space at the start and at the end.
  5. If the result has no characters, the field is not a present field.
- **R4.3** The system stores each price as a price detail with four typed fields.

| Field | Type | Meaning |
| --- | --- | --- |
| `originalText` | string | The price text after R4.2. The system stores it for each listing that becomes the last listing, and for each `INCOMPLETE` snapshot with a present price. |
| `amountCents` | integer or `null` | The amount multiplied by 100. |
| `currency` | three uppercase letters or `null` | The currency code, for example `USD`. |
| `period` | `MONTH`, `YEAR`, `SEAT_MONTH`, `SEAT_YEAR` or `null` | The billing period. |

- **R4.4** The system parses `originalText` into the three parts with these rules. The order of the parts in the text is currency, amount, period. Spaces between the parts are optional. The system ignores uppercase and lowercase when it parses. The three parts must be the full text. If the text has other words or characters, the system finds no parts.
  - Currency: `$` is `USD`, `€` is `EUR`, `£` is `GBP`. A three-letter code is that currency.
  - Amount: digits with an optional decimal point and one or two decimals. A comma between digits is a thousands separator. `29` and `29.00` are `2900`. `1,299.50` is `129950`.
  - Period `MONTH`: `/mo`, `/ month` or `per month`.
  - Period `YEAR`: `/yr`, `/ year` or `per year`.
  - Period `SEAT_MONTH`: `/seat/mo`, `/ seat / month` or `per seat per month`.
  - Period `SEAT_YEAR`: `/seat/yr`, `/ seat / year` or `per seat per year`.
- **R4.5** A price is free in one of these two conditions. For a free price, `amountCents` is `0`, and `currency` and `period` are `null`.
  1. The lowercase copy of `originalText` is `free` or `free forever`.
  2. The full text is a currency and an amount of 0, with or without a period. Examples: `$0/mo`, `USD 0.00 per month`, `$0`.
- **R4.6** A price that is not free is a parsed price only if the system finds all three parts. If one or more parts are missing, `amountCents`, `currency` and `period` are `null`.
- **R4.6a** The maximum `amountCents` is 2,147,483,647. If the amount is larger, the price is not a parsed price, and R4.6 applies. A price never causes a poll to fail.
- **R4.7** The system calculates `amountCents` from the digits of the text. The system does not use floating-point arithmetic for this calculation.
- **R4.8** The `price` string of a snapshot is the text that the frontend shows for the price detail.
  - Parsed price: symbol, amount, short period. Examples: `$29/mo`, `€19.50/yr`, `£8/seat/mo`, `$90/seat/yr`.
  - A currency with no symbol uses its code and a space, for example `CHF 29/mo`.
  - The amount has no decimals if it is a whole number. If it is not a whole number, it has two decimals.
  - Free price: `Free`.
  - All other prices: the `originalText` value.
- **R4.9** To compare two titles, taglines or descriptions, the system changes a copy of each normalised text to lowercase. The two texts are equal if the two lowercase copies are identical.
- **R4.10** Two prices are equal in one of these two conditions. In all other conditions they are not equal.
  1. The two `amountCents` values are not `null`, and `amountCents`, `currency` and `period` are identical.
  2. The two `amountCents` values are `null`, and the lowercase copies of the two `originalText` values are identical.
- **R4.11** The system uses lowercase copies only for R4.4, R4.5, R4.9 and R4.10. The system stores and shows each text with the uppercase and lowercase letters that the source sent.
- **R4.12** If the four fields of a listing are equal to the last listing, the last listing does not change (R5.1). Thus these two differences are not a change: a difference in uppercase and lowercase only, and a different format of the same price.

### R5. Changes

- **R5.1** After each poll, the system uses this table. The table gives `changed`, the change list and the new state.

| Last listing | Listed flag | Poll status | `changed` | Change list | New state |
| --- | --- | --- | --- | --- | --- |
| `none` | not set | `OK` | `false` | empty | Last listing is this listing. Listed flag is `true`. |
| `none` | not set | `NOT_LISTED` | `false` | empty | No change of state. |
| exists | `true` | `OK`, four fields equal | `false` | empty | No change of state. |
| exists | `true` | `OK`, one or more fields not equal | `true` | One entry for each field that is not equal. | Last listing is this listing. |
| exists | `true` | `NOT_LISTED` | `true` | One `availability` entry: `LISTED` to `NOT_LISTED`. | Listed flag is `false`. |
| exists | `false` | `NOT_LISTED` | `false` | empty | No change of state. |
| exists | `false` | `OK` | `true` | One `availability` entry: `NOT_LISTED` to `LISTED`. Also one entry for each field that is not equal. | Last listing is this listing. Listed flag is `true`. |
| all | all | `INCOMPLETE` or `FAILED` | `false` | empty | No change of state. |

- **R5.2** The system compares a listing with the last listing. The system does not compare a listing with the snapshot before it.
- **R5.3** A change list entry is `{ field, from, to }`. The `field` value is `title`, `tagline`, `price`, `description` or `availability`. The `from` value is from the last listing. The `to` value is from the new listing. A `price` entry uses the text from R4.8. An `availability` entry uses `LISTED` and `NOT_LISTED`.
- **R5.4** For an `OK` snapshot with `changed: false`, the listing fields of the snapshot are the values of the last listing. This includes `priceDetail.originalText`.
- **R5.4a** Example: the last listing has `originalText` `$29/mo`. The next poll gets `USD 29 per month`. The new snapshot shows `$29/mo`. The system does not store `USD 29 per month`.
- **R5.5** Each snapshot has a `firstListing` value. It is `true` only for the snapshot from the first row of R5.1. For all other snapshots it is `false`.

### R6. Summaries

- **R6.1** When the system stores a snapshot, it sets `summaryStatus` and `summary` from this table.

| Condition | `summaryStatus` | `summary` |
| --- | --- | --- |
| `changed` is `false`. | `NOT_NEEDED` | `null` |
| The change list has only an `availability` entry to `NOT_LISTED`. | `READY` | `The listing is no longer available at the source.` |
| The change list has only an `availability` entry to `LISTED`. | `READY` | `The listing is available at the source again.` |
| The change list has one or more listing field entries. | `PENDING` | `null` |

- **R6.2** The system makes no LLM call for the first three rows of R6.1.
- **R6.3** The system does summary work in the background. Polling does not wait for summary work.
- **R6.3a** Summary work runs in passes. A new pass starts a maximum of 5 seconds after the last pass ended. Each pass does R6.4b, then R6.11, then one batch if R6.11 permits.
- **R6.3b** The change of the UTC day needs no special action. The first pass of the new day finds a daily count of 0.
- **R6.4** A `PENDING` snapshot is ready for summary work in one of these two conditions. It has no retry time. Or its retry time is not later than the current time.
- **R6.4a** A `CAP_REACHED` snapshot waits for the daily count of a later UTC day. It is not final.
- **R6.4b** Before each comparison in R6.11, the system examines each `CAP_REACHED` snapshot. If its `fetchedAt` is more than `LLM_CAP_WAIT_HOURS` hours before the current time, the system sets `summaryStatus` to `CAP_EXPIRED`. Thus the change to `CAP_EXPIRED` occurs in the first pass after the age limit, not at the limit.
- **R6.5** The system has a maximum of one LLM call in progress.
- **R6.6** For each LLM call, the system makes one batch. The batch has a maximum of `LLM_BATCH_SIZE` snapshots. The system fills the batch in this order:
  1. Ready `PENDING` snapshots in the order of `fetchedAt`, earliest first.
  2. If the batch is not full, `CAP_REACHED` snapshots in the order of `fetchedAt`, newest first.
- **R6.6a** When the system puts a `CAP_REACHED` snapshot into a batch, it sets its `summaryStatus` to `PENDING`. The attempt count of the snapshot keeps its value.
- **R6.7** The system does not wait for more snapshots. If one snapshot is ready, the batch has one snapshot.
- **R6.8** `LLM_BATCH_SIZE` is an integer from 1 to 5. The default is 1.
- **R6.9** The LLM request contains, for each snapshot in the batch, the snapshot id, the competitor id and the change list.
- **R6.9a** The instructions for the LLM are in the system text. The user text contains only the data from R6.9.
- **R6.9b** If `LLM_BATCH_SIZE` is 1, the user text starts with the change list. Each entry is one line in the format `<field>: <from> -> <to>`. The competitor id and the snapshot id follow the change list.
- **R6.10** The system counts LLM calls for each UTC day. The count is the number of usage records of that day (R11.6). One batch is one LLM call.
- **R6.11** Before the system makes a batch, it compares the count with `LLM_DAILY_CAP`. If the count is not less than the cap, the system makes no batch and no LLM call. The system sets `summaryStatus` to `CAP_REACHED` for each ready `PENDING` snapshot.
- **R6.11a** Polling continues when the count is not less than the cap. The system stores snapshots and change lists as usual.
- **R6.12** If the count is less than the cap, the system makes the LLM call. The call can end with one error from this table.

| `summaryError` | Condition |
| --- | --- |
| `TIMEOUT` | No complete answer in `LLM_TIMEOUT_MS`. |
| `ERROR` | The connection failed, or the HTTP status is not `200`. |
| `INVALID_RESPONSE` | The HTTP status is `200`, and `choices[0].message.content` is not a string with one or more characters. |

- **R6.13** If the call ends with an error, the attempt fails with that error for each snapshot in the batch.
- **R6.13a** If the connector stops with an error that R6.12 does not name, the attempt fails with `ERROR` for each snapshot in the batch. Thus R6.20 applies, and such an error cannot cause attempts with no limit.
- **R6.14** If `LLM_BATCH_SIZE` is 1, the answer text is the summary text of the one snapshot in the batch.
- **R6.15** If `LLM_BATCH_SIZE` is more than 1, the request tells the LLM to answer with JSON in this format. This rule also applies to a batch with one snapshot.

```json
{ "summaries": [{ "snapshotId": "…", "summary": "…" }] }
```

- **R6.16** For R6.15, the system accepts the JSON with or without a Markdown code block around it. If the answer text is not JSON in this format, the attempt fails with `INVALID_RESPONSE` for each snapshot in the batch.
- **R6.17** For R6.15, the system finds the summary text of each snapshot by `snapshotId`.
  - If the answer has no entry for a snapshot, the attempt fails with `INVALID_RESPONSE` for that snapshot only.
  - If the answer has two or more entries for a snapshot, the system uses the first entry.
  - The system ignores an entry whose `snapshotId` is not in the batch.
- **R6.18** To examine a summary text, the system first removes whitespace from its start and end. The summary text is usable if the result is a string with 1 to 600 characters.
- **R6.19** If the summary text is usable, the system stores it as `summary`. The system sets `summaryStatus` to `READY`. If the summary text is not usable, the attempt fails with `INVALID_RESPONSE` for that snapshot only.
- **R6.20** The system counts the attempts of each snapshot. After attempt number `n` of a snapshot fails:
  - If `n` is less than `LLM_MAX_ATTEMPTS`, the snapshot stays `PENDING`. The system sets its retry time to the current time plus `2 × 2^(n-1)` seconds.
  - If `n` is equal to `LLM_MAX_ATTEMPTS`, the system sets `summaryStatus` to `FAILED`. The system stores the error of that attempt as `summaryError`.
- **R6.21** The `summaryError` value is `null` unless `summaryStatus` is `FAILED`.
- **R6.22** `FAILED` and `CAP_EXPIRED` are final. The system does no more summary work for that snapshot.
- **R6.23** After a restart, the system continues the summary work for each `PENDING` snapshot and each `CAP_REACHED` snapshot. The daily count, the attempt count and the retry time of each snapshot keep their values.
- **R6.24** If the backend stops during an LLM call, the usage record of that call stays and counts (R11.7). The attempt count of the snapshots in that batch does not increase.

Reason for R6.8: The provided mock LLM cannot answer with JSON. It repeats the first 160 characters of the request. Thus the default batch size is 1, and the answer text is the summary.

Reason for R6.9b: With the mock LLM, the summary is a constant sentence and the first 160 characters of the user text. Thus the user sees the start of the change list in the summary. This is a property of the mock, not a real summary.

### R7. History

- **R7.1** The system stores one snapshot for each poll. This includes polls with no change and polls that failed.
- **R7.2** One time each hour, the system removes each snapshot whose `fetchedAt` is more than `RETENTION_DAYS` days before the current time.
- **R7.3** R7.2 does not remove the last listing or the listed flag of a competitor.

### R8. API

- **R8.1** `GET /api/competitors` answers `200` with a list of `Competitor` objects. The order is by `id`, ascending.
- **R8.1a** The competitors request accepts one optional query parameter, `state`. The value is `ACTIVE` or `PAUSED`. The answer then has only competitors with that state. Without `state`, the answer has all competitors. If the value is not valid, the answer is `400`.

```jsonc
// Competitor
{
  "id": "acme-crm",
  "state": "ACTIVE",                      // ACTIVE | PAUSED
  "createdAt": "2026-09-10T11:00:00Z",
  "lastPolledAt": "2026-09-10T12:00:00Z", // fetchedAt of the newest snapshot, or null
  "lastStatus": "OK",                     // status of the newest snapshot, or null
  "lastChangedAt": "2026-09-10T12:00:00Z",// fetchedAt of the newest snapshot with changed: true, or null
  "changedInLast24h": true
}
```

- **R8.2** `changedInLast24h` is `true` if `lastChangedAt` is not `null` and is less than 24 hours before the time of the request. In all other conditions it is `false`.
- **R8.3** `POST /api/competitors` with body `{ "id": string }` answers `201` with `{ "id": string }`, or `400`, or `409` (R1).
- **R8.4** `DELETE /api/competitors/:id` answers `204` or `404` (R1).
- **R8.4a** `PATCH /api/competitors/:id` with body `{ "state": "ACTIVE" | "PAUSED" }` sets the state (R1.10, R1.15). It answers `200` with the `Competitor` object.
- **R8.4b** If the competitor already has the requested state, the PATCH request changes nothing and answers `200`. If the body is not valid, the answer is `400`. If the system does not track the id, the answer is `404`.
- **R8.5** `GET /api/competitors/:id/snapshots` answers `200` with a list of `Snapshot` objects. The order is by `fetchedAt`, newest first. If the system does not track the id, the answer is `404`.
- **R8.6** The snapshots request accepts two optional query parameters.
  - `limit`: an integer from 1 to 200. The default is 50. The answer has a maximum of `limit` snapshots.
  - `before`: an ISO 8601 time. The answer has only snapshots whose `fetchedAt` is earlier than `before`.
- **R8.7** If `limit` or `before` is not valid, the answer is `400`.

```jsonc
// Snapshot
{
  "id": "…",
  "fetchedAt": "2026-09-10T12:00:00Z",
  "status": "OK",            // OK | INCOMPLETE | NOT_LISTED | FAILED
  "error": null,             // TIMEOUT | NETWORK | HTTP_ERROR | INVALID_BODY | null
  "title": "Acme CRM",       // string or null
  "tagline": "Simple CRM for small teams",
  "price": "$29/mo",         // text from R4.8, or null
  "priceDetail": {           // null if price is null
    "originalText": "USD 29 per month",
    "amountCents": 2900,     // integer or null
    "currency": "USD",       // or null
    "period": "MONTH"        // MONTH | YEAR | SEAT_MONTH | SEAT_YEAR | null
  },
  "description": "Track leads and deals in one place.",
  "changed": true,
  "firstListing": false,     // R5.5
  "changes": [{ "field": "price", "from": "$39/mo", "to": "$29/mo" }],
  "summary": "Price dropped from $39/mo to $29/mo.", // string or null
  "summaryStatus": "READY",  // NOT_NEEDED | PENDING | READY | FAILED | CAP_REACHED | CAP_EXPIRED
  "summaryError": null       // TIMEOUT | ERROR | INVALID_RESPONSE | null
}
```

- **R8.8** `GET /api/status` answers `200` with this object.

```jsonc
{
  "scheduler": {
    "dueCount": 12,     // number of competitors that are due (R2.2) and have no poll in progress
    "lagSeconds": 40    // current time minus the earliest due time of those competitors. 0 if dueCount is 0.
  },
  "llm": { "callsToday": 153, "dailyCap": 2000 }
}
```

### R9. Frontend

The frontend uses React. It has no styling requirements.

- **R9.1** The competitor list view has a state filter with three options: `Active`, `Paused` and `All`. The default option is `Active`.
- **R9.1a** The view shows only the competitors that agree with the filter. `Active` shows `ACTIVE` competitors. `Paused` shows `PAUSED` competitors. `All` shows the two states.
- **R9.1b** For each competitor the view shows `id`, `lastPolledAt` and the status text from R9.3.
- **R9.2** The competitor list view shows the text `Changed in last 24h` for each competitor with `changedInLast24h: true`.
- **R9.3** The status text of a `PAUSED` competitor is `Paused`. The status text of an `ACTIVE` competitor is from this table.

| `lastStatus` | Text |
| --- | --- |
| `null` | `Waiting for the first poll` |
| `OK` | `Listed` |
| `INCOMPLETE` | `Last poll was incomplete` |
| `NOT_LISTED` | `Not found at the source` |
| `FAILED` | `Last poll failed` |

- **R9.4** The competitor list view has a form to add a competitor. On `400` it shows `The id is not valid.` On `409` it shows `This competitor is already tracked.`
- **R9.5** Each competitor in the list has a link to its timeline view and these controls.
  - An `ACTIVE` competitor has a `Pause` control. It has no `Remove` control.
  - A `PAUSED` competitor has a `Resume` control and a `Remove` control.
- **R9.5a** The `Remove` control asks the user to confirm. The confirmation text says that the remove also removes the history. The frontend sends the remove request only after the user confirms.
- **R9.6** The timeline view shows the snapshots of one competitor, newest first. For each snapshot it shows `fetchedAt`, `status`, the four listing fields and the change list.
- **R9.7** For each snapshot, the timeline view shows the summary text from this table.

| Condition | Text |
| --- | --- |
| `summaryStatus` is `READY` | The `summary` value. |
| `summaryStatus` is `PENDING` | `Summary in progress.` |
| `summaryStatus` is `FAILED`, `summaryError` is `TIMEOUT` | `No summary: the AI did not answer in time.` |
| `summaryStatus` is `FAILED`, `summaryError` is `ERROR` | `No summary: the AI request failed.` |
| `summaryStatus` is `FAILED`, `summaryError` is `INVALID_RESPONSE` | `No summary: the AI answer was not usable.` |
| `summaryStatus` is `CAP_REACHED` | `Daily AI limit reached. The system writes the summary when calls are available.` |
| `summaryStatus` is `CAP_EXPIRED` | `No summary: the daily AI limit was reached and the wait time ended.` |
| `NOT_NEEDED`, `firstListing` is `true` | `No summary: this is the first listing.` |
| `NOT_NEEDED`, `status` is `OK` or `NOT_LISTED`, `firstListing` is `false` | `No summary: nothing changed.` |
| `NOT_NEEDED`, `status` is `INCOMPLETE` | `No summary: the source sent an incomplete listing.` |
| `NOT_NEEDED`, `status` is `FAILED` | `No summary: the poll failed (<error>).` |

- **R9.8** The timeline view has a `Load more` control. The control requests the next page with `before` set to the oldest `fetchedAt` in the view.
- **R9.9** The two views request their data again every 5 seconds while they are open.
- **R9.10** For the timeline view, the request in R9.9 has no `before` parameter. Its `limit` is the number of snapshots in the view, with a minimum of 50 and a maximum of 200.
- **R9.10a** The view replaces snapshots that have the same `id` and adds new snapshots at the top. The view keeps the older snapshots from `Load more`.
- **R9.10b** If the view has more than 200 snapshots, R9.9 does not refresh the snapshots after the first 200.

### R10. Operation

- **R10.1** The command `docker compose up` starts the database, the backend, the frontend, the provided source and the provided mock LLM.
- **R10.2** The same command applies the database migrations before the backend starts.
- **R10.3** With the default configuration, the system uses the provided mock LLM. No key and no account are necessary.
- **R10.4** The system reads its configuration from these environment variables.

| Variable | Default | Meaning |
| --- | --- | --- |
| `SOURCE_BASE_URL` | `http://localhost:4002` | Address of the source. |
| `POLL_INTERVAL_SECONDS` | `900` | Time between two polls of one competitor (R2.1). |
| `QUIET_POLL_INTERVAL_SECONDS` | value of `POLL_INTERVAL_SECONDS` | Time between two polls of one quiet competitor (R2.1b). |
| `QUIET_AFTER_HOURS` | `24` | Time with no change after which a competitor is a quiet competitor (R2.1a). |
| `SOURCE_MAX_RPS` | `4` | Maximum request starts each second (R2.4). A number more than 0, for example `4.5`. The source limit is 5. |
| `SOURCE_TIMEOUT_MS` | `10000` | Timeout of one source request. |
| `LLM_BASE_URL` | `http://localhost:4001/v1` | Address of the LLM. The default is the mock LLM. |
| `LLM_API_KEY` | `mock` | Key for the LLM. |
| `LLM_MODEL` | `mock-llm` | Model name in the LLM request. |
| `LLM_TIMEOUT_MS` | `15000` | Timeout of one LLM call. |
| `LLM_MAX_ATTEMPTS` | `3` | Maximum attempts for one snapshot. |
| `LLM_BATCH_SIZE` | `1` | Maximum snapshots in one batch, from 1 to 5 (R6.8). |
| `LLM_DAILY_CAP` | `2000` | Maximum LLM calls in one UTC day. |
| `LLM_CAP_WAIT_HOURS` | `48` | Maximum age of a `CAP_REACHED` snapshot (R6.4b). |
| `RETENTION_DAYS` | `90` | Age at which the system removes a snapshot. |

- **R10.4a** If a configuration value is not valid, the backend prints the name of the variable and does not start.
- **R10.5** The compose file sets `POLL_INTERVAL_SECONDS` to `60`. The reason is that the provided source changes its listings every 120 seconds.
- **R10.6** The compose file sets `SOURCE_BASE_URL` and `LLM_BASE_URL` to the addresses of the provided source and the provided mock LLM in the compose network.
- **R10.7** Automated tests do not depend on the content of the provided `listings.json`. They use a fixture file of this project or a test double of the source.
- **R10.8** The acceptance tests are these six. Each test goes from the add request to the timeline answer.
  1. A price decrease.
  2. A listing that goes to `NOT_LISTED` and comes back.
  3. A free price.
  4. A price for each seat.
  5. A `429` from the source. It delays the requests for all competitors and makes no snapshot. Polling continues after the wait time.
  6. An LLM timeout, and a daily count at the cap. The snapshot and its change list stay. The timeline gives the correct `summaryStatus` and `summaryError`. Polling continues.

### R11. LLM connector

- **R11.1** The backend has one LLM connector module. All LLM calls go through this module.
- **R11.2** The connector has one function. Its input is an operation name, a system text, a user text and an item count. Its output is the answer text or one error from R6.12.
- **R11.2a** The connector does not know about batches. Summary work writes the request text and reads the answer text (R6.14 to R6.19). Summary work sends the number of snapshots in the batch as the item count.
- **R11.3** Code outside the connector contains no LLM address, no key, no model name and no provider format.
- **R11.4** The connector uses the OpenAI Chat Completions request and response format.
- **R11.5** The connector reads the address, the key and the model from `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL`. Thus a different model or a different compatible provider needs no code change.
- **R11.6** The connector stores one usage record for each LLM call. The record has these fields.

| Field | Meaning |
| --- | --- |
| `calledAt` | Start time of the call. |
| `operation` | The operation name from R11.2. This build has one operation: `CHANGE_SUMMARY`. |
| `model` | The `LLM_MODEL` value at the time of the call. |
| `result` | `OK`, or the error from R6.12. A failure in R6.16 to R6.19 does not change this value. `null` while the call is in progress, and after R6.24. |
| `itemCount` | The item count from R11.2. |
| `durationMs` | Time from the start of the call to its result. |
| `promptTokens`, `completionTokens` | The values from the `usage` object of the answer. `null` if the answer has none. |

- **R11.7** The connector stores the usage record before it sends the request. It adds the result when the call ends.
- **R11.8** When the user removes a competitor, the system keeps the usage records. Thus the daily count does not decrease.
- **R11.9** R7.2 also applies to usage records. The time field is `calledAt`.
- **R11.10** Automated tests use the provided mock LLM or a test double of the connector. No automated test calls a paid provider.
- **R11.11** Tests of R6.15 to R6.19 use a test double. The test double gives a valid JSON answer, an answer with a missing entry, and an answer that is not JSON.

Examples for R11.5:

| Provider | `LLM_BASE_URL` | `LLM_MODEL` |
| --- | --- | --- |
| Provided mock LLM (default) | `http://localhost:4001/v1` | `mock-llm` |
| OpenAI | `https://api.openai.com/v1` | a model id of that provider |
| Ollama on the host | `http://host.docker.internal:11434/v1` | a model id on that Ollama server |

## 4. Production numbers

The brief gives four production numbers. They do not agree.

| Need | Limit | Result |
| --- | --- | --- |
| 6,000 competitors each 15 minutes is 6.7 requests each second. | The source permits 5 requests each second. | The need is larger than the limit. At the limit of 5, one full round takes 20 minutes with no retries. At 4.5 requests each second, it takes 22 minutes. |
| A maximum of 576,000 polls each day. Each poll can be a change. | 2,000 LLM calls each day. | The cap counts attempts, not competitors. One competitor can change many times each day, and each retry is one more call. With a batch size of 1 and no retries, the cap permits 2,000 changes each day. |
| The system stores each poll for 90 days. | No limit. | 6,000 × 96 × 90 is 52 million snapshots. |

### Decision 1: quiet competitors have a longer poll interval

- In this build: R2.1a to R2.1c. Competitors with a recent change keep the short interval. Quiet competitors use `QUIET_POLL_INTERVAL_SECONDS`.
- Production values: `POLL_INTERVAL_SECONDS=900`, `QUIET_POLL_INTERVAL_SECONDS=1800`, `SOURCE_MAX_RPS=4.5`.
- Example: 1,500 competitors at 15 minutes and 4,500 quiet competitors at 30 minutes is 4.2 requests each second.
- This policy is sufficient for that mix only. If more competitors change, more competitors use the short interval, and the load increases. Then `lagSeconds` increases.
- In this build: if the load is still too large, R2.12 applies. `GET /api/status` shows the delay as `lagSeconds`.
- Not in this build: more than two intervals, and an interval that the user sets for one competitor.

### Decision 2: the change list shows the change without the LLM, and batches increase the capacity

- In this build: each change has a change list (R5.3). If there is no summary, the user still reads the change.
- In this build: polling does not stop at the cap (R6.11a). A `CAP_REACHED` snapshot waits a maximum of 48 hours for a later day (R6.4a, R6.4b).
- In this build: on the later day, new changes are first. Then the `CAP_REACHED` snapshots follow, newest first (R6.6).
- In this build: availability changes use no LLM calls (R6.2).
- In this build: batches (R6.6). With `LLM_BATCH_SIZE=5`, 2,000 calls give a maximum of 10,000 summaries each day. The real number is smaller, because R6.7 does not wait for a full batch.
- Risk of batches: one call that fails causes a failed attempt for a maximum of 5 snapshots.
- Risk of batches: the cap counts calls, but the cost follows the tokens. A batch of 5 costs more than a batch of 1. The daily cap does not show this cost.
- Not in this build: use the calls for price changes first, then title changes, then text changes.

### Decision 3: one snapshot for each poll, with the listing text stored one time

- In this build: `plan.md` defines the schema. Snapshots with no change refer to the same stored listing.
- In this build: the snapshots request uses an index on competitor and `fetchedAt`. R7.2 removes snapshots in groups of a limited size.
- Not in this build: divide the snapshot table by month. Remove a full month in one operation.

## 5. Not in this build

- Authentication, and more than one user.
- More than one backend process. The rate limit (R2.4) and the due-time order (R2.3) are correct for one process only.
- More than two poll intervals, and LLM call priority (section 4).
- A batch size that changes automatically with the load.
- A connector for a provider that does not use the OpenAI Chat Completions format. Such a provider needs a second adapter behind the function in R11.2.
- Model selection for each operation, a fallback model, and a cost calculation from the usage records.
- A second try for `FAILED` or `CAP_EXPIRED` summaries.
- Detection of a text change in uppercase and lowercase only (R4.12).
- A rule that accepts a field as empty after many `INCOMPLETE` polls. An `INCOMPLETE` poll is always a fault.
- History of a removed competitor. To keep the history, the user pauses the competitor (R1.10).
- Currencies whose smallest unit is not 1/100. `amountCents` always multiplies the amount by 100.
- Billing periods other than the four in R4.3, and prices with no period. Such a price is not a parsed price (R4.6).
- An LLM that parses a price when R4.4 finds no parts. The design: one LLM call for each different `originalText`, a stored answer for later polls, and R4.6 if the answer is not valid. The provided source sends no such price.
- A source with a rate limit for each id. If such a source answers `429` to one competitor at each request, that competitor stays first in the order of R2.3 and delays the other competitors. The provided source has one limit for all ids.
- Styling.

## 6. Open questions

There are no open questions.
