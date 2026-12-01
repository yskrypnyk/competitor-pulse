import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';

/** One answer of the fake source. */
export type FakeAnswer =
  | {
      readonly kind: 'RESPONSE';
      readonly status: number;
      readonly headers: Readonly<Record<string, string>>;
      readonly body: string;
    }
  /** The server closes the connection with no answer. */
  | { readonly kind: 'CLOSE' }
  /** The server gives no answer. The request stays open until the server closes. */
  | { readonly kind: 'HANG' };

/** An answer with a JSON body. */
export const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): FakeAnswer => ({
  kind: 'RESPONSE',
  status,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

/** An answer with a text body, for example HTML. */
export const text = (status: number, body: string): FakeAnswer => ({
  kind: 'RESPONSE',
  status,
  headers: { 'content-type': 'text/html' },
  body,
});

/** `200` with a listing. The fields can have any type, so a test can send a field that is not valid. */
export const listing = (fields: Record<string, unknown>): FakeAnswer => json(200, fields);

export const notFound = (): FakeAnswer => json(404, { error: 'not_found' });

/** `429`. `retryAfter` is the header value, or `null` for no header. */
export const rateLimited = (retryAfter: string | null): FakeAnswer =>
  json(429, { error: 'rate_limited' }, retryAfter === null ? {} : { 'retry-after': retryAfter });

export const closeConnection = (): FakeAnswer => ({ kind: 'CLOSE' });

export const hang = (): FakeAnswer => ({ kind: 'HANG' });

/** An answer that waits for the test. */
export interface HeldAnswer {
  /** Ends when the request for this answer is at the server. */
  readonly arrived: Promise<void>;
  /** Sends the answer. */
  release(answer: FakeAnswer): void;
}

export interface RecordedRequest {
  readonly id: string;
  /** The time at which the request came to the server, from the `now` function of the server. */
  readonly startedAt: Date;
}

type Planned = { readonly held: false; readonly answer: FakeAnswer } | HeldPlan;

interface HeldPlan {
  readonly held: true;
  /** The request has come. `send` gives it the answer. */
  onArrival(send: (answer: FakeAnswer) => void): void;
}

export interface FakeSourceOptions {
  /** The clock for the start times of the requests. The default is the system time. */
  readonly now?: () => Date;
}

/**
 * A source for tests: a real HTTP server in the test process, with `GET /listings/:id`.
 * A test sets the next answers of each id and reads the requests that came.
 * An id with no answer gets `404`, as an id that the real source does not know.
 */
export class FakeSourceServer {
  private readonly planned = new Map<string, Planned[]>();
  private readonly defaults = new Map<string, FakeAnswer>();
  private readonly recorded: RecordedRequest[] = [];
  private readonly sockets = new Set<Socket>();
  private requestWaiters: (() => void)[] = [];

  private constructor(
    private readonly server: Server,
    readonly url: string,
    private readonly now: () => Date,
  ) {}

  static async start(options: FakeSourceOptions = {}): Promise<FakeSourceServer> {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('The fake source has no port');
    }
    const source = new FakeSourceServer(
      server,
      `http://127.0.0.1:${address.port}`,
      options.now ?? ((): Date => new Date()),
    );
    server.on('connection', (socket) => {
      source.sockets.add(socket);
      socket.on('close', () => source.sockets.delete(socket));
    });
    server.on('request', (request, response) => {
      source.handle(request, response);
    });
    return source;
  }

  /** Adds answers for the next requests of an id, in this order. */
  enqueue(id: string, ...answers: FakeAnswer[]): void {
    this.plansOf(id).push(...answers.map((answer): Planned => ({ held: false, answer })));
  }

  /** Sets the answer of an id for each request after its next answers. */
  setDefault(id: string, answer: FakeAnswer): void {
    this.defaults.set(id, answer);
  }

  /** Adds an answer that waits: the request stays open until the test calls `release`. */
  hold(id: string): HeldAnswer {
    let send: ((answer: FakeAnswer) => void) | undefined;
    let released: FakeAnswer | undefined;
    let markArrived: () => void = () => undefined;
    const arrived = new Promise<void>((resolve) => {
      markArrived = resolve;
    });
    this.plansOf(id).push({
      held: true,
      onArrival: (sendAnswer) => {
        send = sendAnswer;
        markArrived();
        if (released !== undefined) {
          sendAnswer(released);
        }
      },
    });
    return {
      arrived,
      release: (answer) => {
        released = answer;
        send?.(answer);
      },
    };
  }

  /** All requests for listings, in the order of their arrival. */
  get requests(): readonly RecordedRequest[] {
    return [...this.recorded];
  }

  requestsFor(id: string): readonly RecordedRequest[] {
    return this.recorded.filter((request) => request.id === id);
  }

  /** Ends when the server has `count` requests or more. */
  async waitForRequests(count: number): Promise<void> {
    while (this.recorded.length < count) {
      await new Promise<void>((resolve) => this.requestWaiters.push(resolve));
    }
  }

  /** Closes the server and all open connections. */
  async close(): Promise<void> {
    for (const socket of this.sockets) {
      socket.destroy();
    }
    await new Promise<void>((resolve) =>
      this.server.close(() => {
        resolve();
      }),
    );
  }

  private plansOf(id: string): Planned[] {
    let plans = this.planned.get(id);
    if (plans === undefined) {
      plans = [];
      this.planned.set(id, plans);
    }
    return plans;
  }

  private handle(request: IncomingMessage, response: ServerResponse): void {
    const match = /^\/listings\/([^/?]+)$/.exec(request.url ?? '');
    if (request.method !== 'GET' || match?.[1] === undefined) {
      this.send(response, notFound());
      return;
    }
    const id = decodeURIComponent(match[1]);
    this.recorded.push({ id, startedAt: this.now() });
    const waiters = this.requestWaiters;
    this.requestWaiters = [];
    waiters.forEach((wake) => {
      wake();
    });

    const plan = this.plansOf(id).shift();
    if (plan === undefined) {
      this.send(response, this.defaults.get(id) ?? notFound());
    } else if (plan.held) {
      plan.onArrival((answer) => {
        this.send(response, answer);
      });
    } else {
      this.send(response, plan.answer);
    }
  }

  private send(response: ServerResponse, answer: FakeAnswer): void {
    if (answer.kind === 'HANG') {
      return;
    }
    if (answer.kind === 'CLOSE') {
      response.socket?.destroy();
      return;
    }
    response.writeHead(answer.status, answer.headers);
    response.end(answer.body);
  }
}
