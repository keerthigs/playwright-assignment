import { expect, type Page, type Route } from '@playwright/test';

/** Contract of POST /api/send-message, as consumed by the app under test. */
export interface SendMessageRequestBody {
  message: string;
}

export interface SendMessageResponseBody {
  success: boolean;
  message?: string;
  error?: string;
}

/** What the mock saw arrive from the browser - used by tests to assert the request contract. */
export interface RecordedRequest {
  method: string;
  contentType: string | undefined;
  body: SendMessageRequestBody;
}

type Behaviour = (route: Route, body: SendMessageRequestBody) => Promise<void>;

const ENDPOINT = '**/api/send-message';

/**
 * A scriptable fake of the "send message" API, built on page.route().
 *
 * Default behaviour is a happy-path echo (`{ success: true, message }`), so a test only
 * configures the mock when it wants something other than success. Each test gets its own
 * instance via the `messageApi` fixture, so behaviour never leaks between tests.
 *
 * Latency is modelled with hold()/release rather than setTimeout: the test decides exactly
 * when the "server" answers, which is faster and deterministic (no sleeps, no flakiness).
 */
export class MessageApiMock {
  /** Every request that reached the endpoint, in arrival order. */
  readonly requests: RecordedRequest[] = [];

  private behaviour: Behaviour = (route, body) => this.json(route, 200, { success: true, message: body.message });
  private gate: Promise<void> | undefined;
  private completed = 0;

  constructor(private readonly page: Page) {}

  async install(): Promise<void> {
    await this.page.route(ENDPOINT, (route) => this.handle(route));
  }

  // ---- behaviours a test can opt into -------------------------------------------------

  /** 200 OK with a custom body (e.g. server-side normalisation of the message). */
  respondWith(build: (body: SendMessageRequestBody) => SendMessageResponseBody): void {
    this.behaviour = (route, body) => this.json(route, 200, build(body));
  }

  /** Business-level rejection: HTTP 422 with `{ success: false, error }`. */
  reject(error = 'Message rejected'): void {
    this.behaviour = (route) => this.json(route, 422, { success: false, error });
  }

  /** Infrastructure failure: HTTP 500 with a non-JSON body, like a gateway error page. */
  serverError(): void {
    this.behaviour = (route) =>
      route.fulfill({ status: 500, contentType: 'text/html', body: '<h1>500 Internal Server Error</h1>' });
  }

  /** Transport failure: the request never gets a response (offline, DNS, connection reset). */
  networkError(): void {
    this.behaviour = (route) => route.abort('connectionfailed');
  }

  /** Back to the default happy path (used to simulate "the service recovered"). */
  succeed(): void {
    this.behaviour = (route, body) => this.json(route, 200, { success: true, message: body.message });
  }

  /**
   * Simulates a slow API: from now on responses are withheld until the returned function is called.
   * Requests that arrive while held are still recorded immediately.
   */
  hold(): () => void {
    let open!: () => void;
    this.gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    return () => {
      this.gate = undefined;
      open();
    };
  }

  // ---- synchronisation helpers --------------------------------------------------------

  /** Resolves once the mock has fully answered (or aborted) at least `count` requests. */
  async waitForCompleted(count: number): Promise<void> {
    await expect
      .poll(() => this.completed, { message: `mock should have answered at least ${count} request(s)` })
      .toBeGreaterThanOrEqual(count);
  }

  /** Resolves once at least `count` requests have reached the mock (they may still be held). */
  async waitForRequests(count: number): Promise<void> {
    await expect
      .poll(() => this.requests.length, { message: `mock should have received at least ${count} request(s)` })
      .toBeGreaterThanOrEqual(count);
  }

  // ---- internals ----------------------------------------------------------------------

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const body = request.postDataJSON() as SendMessageRequestBody;
    this.requests.push({ method: request.method(), contentType: request.headers()['content-type'], body });

    if (this.gate) await this.gate;
    await this.behaviour(route, body);
    this.completed += 1;
  }

  private json(route: Route, status: number, body: SendMessageResponseBody): Promise<void> {
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  }
}
