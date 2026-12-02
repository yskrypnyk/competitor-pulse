import { SummaryError } from '../../../src/domain/enums';
import type {
  LlmAnswer,
  LlmConnector,
  LlmRequest,
} from '../../../src/domain/interfaces/llm-connector.interface';

/** One planned result of the fake connector: an answer, or an error that the call throws. */
export type FakeLlmResult = LlmAnswer | Error;

export interface HeldLlmResult {
  /** Ends when the call for this result has started. */
  readonly arrived: Promise<void>;
  release(result: FakeLlmResult): void;
}

type Planned =
  | { readonly held: false; readonly result: FakeLlmResult }
  | { readonly held: true; onArrival(finish: (result: FakeLlmResult) => void): void };

export const answer = (text: string): LlmAnswer => ({ ok: true, text });

export const failure = (error: SummaryError): LlmAnswer => ({ ok: false, error });

/**
 * An LLM connector for the tests of the summary work. It stores no usage record.
 * A test sets the next results and reads the calls. With no planned result, a call gives a
 * fixed summary.
 */
export class FakeLlmConnector implements LlmConnector {
  static readonly DEFAULT_TEXT = 'The listing changed.';

  private readonly planned: Planned[] = [];
  private readonly recorded: LlmRequest[] = [];
  private active = 0;
  private maxActive = 0;

  enqueue(...results: FakeLlmResult[]): void {
    this.planned.push(...results.map((result): Planned => ({ held: false, result })));
  }

  /** Adds a result that waits: the call stays in progress until the test calls `release`. */
  hold(): HeldLlmResult {
    let finish: ((result: FakeLlmResult) => void) | undefined;
    let released: FakeLlmResult | undefined;
    let markArrived: () => void = () => undefined;
    const arrived = new Promise<void>((resolve) => {
      markArrived = resolve;
    });
    this.planned.push({
      held: true,
      onArrival: (finishCall) => {
        finish = finishCall;
        markArrived();
        if (released !== undefined) {
          finishCall(released);
        }
      },
    });
    return {
      arrived,
      release: (result) => {
        released = result;
        finish?.(result);
      },
    };
  }

  get calls(): readonly LlmRequest[] {
    return [...this.recorded];
  }

  get maxCallsInProgress(): number {
    return this.maxActive;
  }

  async complete(request: LlmRequest, signal?: AbortSignal): Promise<LlmAnswer> {
    this.recorded.push(request);
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    try {
      const result = await this.resultOf(this.planned.shift(), signal);
      if (result instanceof Error) {
        throw result;
      }
      return result;
    } finally {
      this.active -= 1;
    }
  }

  private resultOf(plan: Planned | undefined, signal?: AbortSignal): Promise<FakeLlmResult> {
    if (plan === undefined) {
      return Promise.resolve(answer(FakeLlmConnector.DEFAULT_TEXT));
    }
    if (!plan.held) {
      return Promise.resolve(plan.result);
    }
    return new Promise((resolve) => {
      signal?.addEventListener('abort', () => {
        resolve(failure(SummaryError.ERROR));
      });
      plan.onArrival(resolve);
    });
  }
}
