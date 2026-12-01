# Messaging App QA Framework - Playwright + TypeScript

A mini test framework that automates a realistic send-message flow in a simple messaging app, with a Page Object Model, a reusable mocked API (including slow and failing responses), GitHub Actions CI and reporting.

| | |
|---|---|
| **Task 1** | This repository: the framework, tests, CI and reporting |
| **Task 2** | Test Plan Strategy + Test Design for "Insights Overview": [docs/task-2-insights-overview-test-plan.md](docs/task-2-insights-overview-test-plan.md) |

---

## 📦 Setup

**Requirements:** Node.js 18 or newer (developed on Node 18.20, CI runs Node 22) and npm.

```bash
npm ci                    # install dependencies (use `npm install` if you have no lockfile)
npm run install:browsers  # download Chromium (one-time, ~150 MB)
npm test                  # run the suite on Chromium
npm run report            # open the HTML report from the last run
```

The app under test is started automatically by Playwright (`webServer` in [playwright.config.ts](playwright.config.ts)) - there is nothing to start by hand.

| Command | What it does |
|---|---|
| `npm test` | Whole suite, Chromium |
| `npm run test:smoke` | Only tests tagged `@smoke` |
| `npm run test:headed` | Watch the browser run |
| `npm run test:ui` | Playwright UI mode (time-travel debugging) |
| `npm run test:all-browsers` | Chromium + Firefox + WebKit (run `npx playwright install` first) |
| `npm run typecheck` | `tsc --noEmit` over the whole project |
| `npm run report` | Serve the last HTML report |
| `npm run serve` | Start only the app, to poke at it manually at http://127.0.0.1:4173 |
| `npx playwright test -g "empty"` | Run tests whose title matches a pattern |
| `PORT=5000 npm test` | Use another port if 4173 is taken (PowerShell: `$env:PORT=5000; npm test`) |

### Viewing reports

- **HTML report** - `npm run report`. Shows each scenario as named steps, with screenshot, video and trace for failures.
- **JUnit XML** - `test-results/junit.xml`, for dashboards or test-management tools.
- **In CI** - open the workflow run on GitHub and download the `playwright-report` artifact (unzip, then `npx playwright show-report <folder>`). Failures are also annotated inline on the pull request.

---

## 🧱 What is in the repo

```
app/dummy-messaging-app.html     the app under test - exactly as provided, untouched
scripts/serve-app.js             tiny zero-dependency static server for the app
src/
  pages/messenger.page.ts        Page Object: locators + user actions, no assertions
  mocks/message-api.mock.ts      scriptable fake of POST /api/send-message (page.route)
  fixtures/index.ts              `test` with ready-made `messenger` and `messageApi` fixtures
tests/messaging.spec.ts          the scenarios
playwright.config.ts             projects, reporters, retries, web server
.github/workflows/playwright.yml CI
docs/task-2-insights-overview-test-plan.md   Task 2
```

### Scenarios (17 tests x 3 browsers)

| Area | Tests |
|---|---|
| **Happy path** | Type -> click Send -> message appears and input clears `@smoke`; request is a JSON `POST /api/send-message` with `{ message }`; several messages keep their order; the UI shows the *server's* version of the message |
| **Content handling** | HTML markup, a script-injection attempt, quotes/backslashes, emoji, Hebrew (RTL) and a 1,000-character message are all rendered as plain text, never as markup |
| **Validation** | Empty input sends no request and adds nothing `@smoke` |
| **Slow API** | While the response is pending nothing is shown and the text is kept; once the API answers, the message appears `@smoke` |
| **API failures** | For a 422 `{success:false}`, a 500 with a non-JSON body, and a dropped connection: nothing is added, the typed text survives, and the user can retry without retyping |
| **Known defects** | Two `test.fail()` tests documenting real bugs in the app (see below) |

---

## 💡 Decisions and reasoning

**1. Serve the app over HTTP instead of opening `file://`.**
The page calls `fetch('/api/send-message')` with a *relative* URL. From `file://` that resolves to `file:///api/...`, which browsers block and which isn't a sensible thing to intercept. A ~70-line Node server on `127.0.0.1` gives the page a real origin so `page.route()` works exactly as it would against a real site. It has no dependencies (nothing to patch), serves a single allow-listed file (no path handling, so no traversal), and answers any un-mocked `/api/*` call with a clear 404, so a test that forgets to mock fails loudly instead of passing by accident.

**2. The provided HTML is not modified.**
Tests describe how the app *actually* behaves. Because the app has no `data-testid`s, locators are role/placeholder based (`getByRole('button', { name: 'Send' })`), which is also what a user perceives and survives markup refactors.

**3. Mocking with `page.route()`, wrapped in a `MessageApiMock` class.**
Raw `page.route()` in each test would repeat itself and bury intent. The class gives a readable vocabulary - `reject()`, `serverError()`, `networkError()`, `respondWith()`, `hold()` - a default happy-path echo (so most tests configure nothing), and a record of every request so tests can assert the **request contract** as well as the UI. I chose it over MSW or json-server because the brief is "no backend" and `page.route()` needs no extra dependency or process. If a real backend later exists, the mock can be removed per test while the page object stays.

**3b. Latency is a gate, not a sleep.**
`hold()` withholds the response until the test calls `release()`. The test decides exactly when the "server" answers, so "nothing is shown while pending" is a deterministic assertion rather than a timing guess, and there is no `waitForTimeout` to slow the suite or flake.

**4. Fixtures instead of `beforeEach`.**
`messenger` depends on `messageApi`, so the route is registered *before* the first navigation; no request can escape un-mocked. Each test gets a fresh page and mock instance, which is why `fullyParallel` is safe.

**5. Page Object rules.**
The page object exposes locators and user-level actions and contains **no assertions**. Tests use Playwright's web-first assertions on those locators (auto-retrying, no manual waits).

**6. Proving that "nothing happened" without sleeping.**
Negative assertions are the classic flake source. The tests avoid it: the empty-input test follows with a valid message and asserts only that one request ever arrived; the failure tests *retry without retyping* (proving the text was kept) and assert the message arrives exactly once. The single unavoidable observation window (double-click) is one short, commented `waitForTimeout(300)`.

**7. Known defects are `test.fail()`, not deleted or skipped.**
The app really does send whitespace-only messages and really does send twice on a double-click (it only clears the input *after* the response). These tests assert the behaviour a user would expect and are marked expected-to-fail: the suite stays green today, and turns **red the day the bug is fixed**, which is the cue to remove the annotation and keep the test as a regression guard. The expectations are my assumptions - there is no spec for this dummy app.

**8. Reporting: Playwright's HTML reporter + JUnit.**
Zero extra tooling, rich output (steps, traces, screenshots, video), and a CI-friendly artifact. I did not add Allure because generating its report needs an extra CLI/runtime; it is a one-line reporter change if the team standardises on it.

**9. CI.**
GitHub Actions on push, PR and manual dispatch: `npm ci` -> typecheck -> install browsers (with OS deps) -> run all three browser projects -> upload the HTML report and JUnit/traces **even when tests fail** (`if: !cancelled()`). One retry in CI (a flake becomes a trace instead of a red build and is reported as "flaky"), `forbidOnly` so a stray `test.only` can't silently skip tests, read-only `permissions`, `concurrency` to cancel superseded runs, and a job timeout.

**10. Playwright is pinned to `~1.61.1`.**
It is the last release that supports Node 18; newer ones require Node 20+. Pinning keeps the repo runnable on the widest range of reviewer machines.

### How the suite itself was verified

Green tests prove little unless they can also go red, so besides running them I ran a **mutation check**: I temporarily broke the app six ways (clear input before sending, append on `success:false`, `innerHTML` instead of `innerText`, remove the empty guard, show typed text instead of the server's, use `PUT` instead of `POST`) and confirmed the intended tests failed for each. I also confirmed the two `test.fail()` tests fail for the intended reason (not a typo). The app file was restored byte-for-byte afterwards.

---

## 🔎 Observations about the app under test

Found while testing (derived from the app's code; the first two are proven by the known-defect tests):

1. **Whitespace-only messages are sent** - the guard is `if (!message)`, and `"   "` is truthy.
2. **Double-click sends the message twice** - the input is cleared only after the response arrives.
3. **No user feedback on failure** - a rejected, 500 or dropped request silently does nothing; the message is neither shown nor flagged. For a 500 with a non-JSON body or a network error the page also throws an unhandled promise rejection.
4. **Enter does not send** - only the button has a handler.
5. **Accessibility** - the input has no `<label>`/`aria-label` (only a placeholder) and new messages are not announced to screen readers (no live region).
6. **No maximum length** is enforced on the input.

---

## ⚠️ Caveats - what I have and have not verified

- **Verified locally (Windows, Node 18.20):** typecheck is clean; 51 tests (17 x Chromium/Firefox/WebKit) pass in CI mode (one Firefox test needed its retry - see the flake note below); `npm ci` from the lockfile works; the mutation check above.
- **The GitHub Actions workflow has not been executed by me** - there is no repository yet. Every command it runs was run locally; the first push is its first real run.
- **One Firefox-on-Windows flake:** twice in full runs a single Firefox test failed in *teardown* with `browserContext.close: Protocol error ... _maybeDontRestoreTabs` (an internal Firefox error, not an assertion) and passed on retry. Run alone, with a single worker, the same tests passed 10/10 times. It appeared only when two Firefox workers started together. It has not been seen on Chromium or WebKit; the CI retry absorbs it, and it should be watched on the Linux runner.
- By default the local scripts run **Chromium only**; Firefox/WebKit run in CI (or with `npm run test:all-browsers`).

---

## 🤖 AI tools used

- **Claude Code** (Anthropic) running **Claude Sonnet 5.5** inside VS Code - used to scaffold the project, write the framework, tests, CI workflow and README, to run the suite and the mutation check, and to draft the Task 2 documents from the supplied specification.
- No other AI tools were used. Every claim in this README about test results comes from commands actually run during development; the items I could not run (the GitHub-hosted CI) are listed in the caveats above.

---

## 🧪 Future improvements and how to scale

- **API test layer**: when a real backend exists, add an `api` Playwright project using the `request` fixture with schema validation (Zod / Ajv) and consumer-driven contracts (Pact); keep UI tests on the mock for speed and use a thin real-backend smoke set.
- **Scale the runner**: `--shard` across CI jobs + the `blob` reporter and `merge-reports` for one combined report; publish the report to GitHub Pages.
- **Quality gates**: ESLint with `eslint-plugin-playwright`, Prettier and a pre-commit hook; Dependabot/Renovate and pin third-party actions to commit SHAs.
- **More coverage**: accessibility (`@axe-core/playwright`), visual regression snapshots, mobile viewports, localisation (RTL layout).
- **Structure as it grows**: typed test-data builders, component objects for reusable widgets (message list, composer), environment config per stage, tagging (`@smoke`, `@regression`) mapped to pipeline stages (smoke on PR, full nightly).
- **Reporting**: Allure or a test-analytics service for history and flake trends.
