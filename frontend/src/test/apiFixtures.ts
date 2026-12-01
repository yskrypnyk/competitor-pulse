/**
 * Answers of the API in the JSON form of R8, for the fake `fetch` of the component tests.
 * The values are plain strings, so the tests also prove that the client reads the JSON form.
 */

export type ApiObject = Readonly<Record<string, unknown>>;

export function apiCompetitor(overrides: ApiObject = {}): ApiObject {
  return {
    id: 'acme-crm',
    state: 'ACTIVE',
    createdAt: '2026-09-10T11:00:00.000Z',
    lastPolledAt: '2026-09-10T12:00:00.000Z',
    lastStatus: 'OK',
    lastChangedAt: null,
    changedInLast24h: false,
    ...overrides,
  };
}

export function apiSnapshot(overrides: ApiObject = {}): ApiObject {
  return {
    id: '1',
    fetchedAt: '2026-09-10T12:00:00.000Z',
    status: 'OK',
    error: null,
    title: 'Acme CRM',
    tagline: 'Simple CRM for small teams',
    price: '$29/mo',
    priceDetail: {
      originalText: 'USD 29 per month',
      amountCents: 2900,
      currency: 'USD',
      period: 'MONTH',
    },
    description: 'Track leads and deals in one place.',
    changed: false,
    firstListing: false,
    changes: [],
    summary: null,
    summaryStatus: 'NOT_NEEDED',
    summaryError: null,
    ...overrides,
  };
}
