import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Socket } from 'node:net';

/** One answer of the fake LLM server. */
export type FakeLlmAnswer =
  | { readonly kind: 'RESPONSE'; readonly status: number; readonly body: string }
  /** The server gives no answer. The request stays open until the server closes. */
  | { readonly kind: 'HANG' }
  /** The server closes the connection with no answer. */
  | { readonly kind: 'CLOSE' };

/** A `200` answer in the OpenAI Chat Completions format. */
export const completion = (
  content: unknown,
  usage: { prompt_tokens: number; completion_tokens: number } | null = {
    prompt_tokens: 12,
    completion_tokens: 7,
  },
): FakeLlmAnswer => ({
  kind: 'RESPONSE',
  status: 200,
  body: JSON.stringify({
    id: 'chatcmpl-test',
    object: 'chat.completion',
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    ...(usage === null ? {} : { usage }),
  }),
});

/** An answer with any status and body text. */
export const raw = (status: number, body: string): FakeLlmAnswer => ({
  kind: 'RESPONSE',
  status,
  body,
});

export const hangLlm = (): FakeLlmAnswer => ({ kind: 'HANG' });

export const closeLlm = (): FakeLlmAnswer => ({ kind: 'CLOSE' });

/** One request that came to the fake LLM server. */
export interface LlmServerRequest {
  readonly path: string;
  readonly authorization: string | undefined;
  /** The parsed JSON body. */
  readonly body: unknown;
}

/** An answer that waits for the test. */
export interface HeldLlmAnswer {
  /** Ends when the request for this answer is at the server. */
  readonly arrived: Promise<void>;
  release(answer: FakeLlmAnswer): void;
}

type Planned =
  | { readonly held: false; readonly answer: FakeLlmAnswer }
  | { readonly held: true; onArrival(send: (answer: FakeLlmAnswer) => void): void };

/**
 * An LLM for the tests of the connector: a real HTTP server in the test process with
 * `POST /v1/chat/completions`. A test sets the next answers and reads the requests.
 * With no planned answer, the server answers `500`.
 */
export class FakeLlmServer {
  private readonly planned: Planned[] = [];
  private readonly recorded: LlmServerRequest[] = [];
  private readonly sockets = new Set<Socket>();

  private constructor(
    private readonly server: Server,
    /** The value for `LLM_BASE_URL`. */
    readonly baseUrl: string,
  ) {}

  static async start(): Promise<FakeLlmServer> {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') {
      throw new Error('The fake LLM server has no port');
    }
    const fake = new FakeLlmServer(server, `http://127.0.0.1:${address.port}/v1`);
    server.on('connection', (socket) => {
      fake.sockets.add(socket);
      socket.on('close', () => fake.sockets.delete(socket));
    });
    server.on('request', (request, response) => {
      void fake.handle(request, response);
    });
    return fake;
  }

  /** Adds answers for the next requests, in this order. */
  enqueue(...answers: FakeLlmAnswer[]): void {
    this.planned.push(...answers.map((answer): Planned => ({ held: false, answer })));
  }

  /** Adds an answer that waits: the request stays open until the test calls `release`. */
  hold(): HeldLlmAnswer {
    let send: ((answer: FakeLlmAnswer) => void) | undefined;
    let released: FakeLlmAnswer | undefined;
    let markArrived: () => void = () => undefined;
    const arrived = new Promise<void>((resolve) => {
      markArrived = resolve;
    });
    this.planned.push({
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

  get requests(): readonly LlmServerRequest[] {
    return [...this.recorded];
  }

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

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    const text = Buffer.concat(chunks).toString('utf8');
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    this.recorded.push({
      path: request.url ?? '',
      authorization: request.headers.authorization,
      body,
    });

    const plan = this.planned.shift();
    if (plan === undefined) {
      this.send(response, raw(500, '{"error":"no planned answer"}'));
    } else if (plan.held) {
      plan.onArrival((answer) => {
        this.send(response, answer);
      });
    } else {
      this.send(response, plan.answer);
    }
  }

  private send(response: ServerResponse, answer: FakeLlmAnswer): void {
    if (answer.kind === 'HANG') {
      return;
    }
    if (answer.kind === 'CLOSE') {
      response.socket?.destroy();
      return;
    }
    response.writeHead(answer.status, { 'content-type': 'application/json' });
    response.end(answer.body);
  }
}
