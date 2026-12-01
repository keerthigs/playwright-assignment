import { test as base, expect } from '@playwright/test';
import { MessageApiMock } from '../mocks/message-api.mock';
import { MessengerPage } from '../pages/messenger.page';

interface Fixtures {
  /** Scriptable fake of POST /api/send-message, installed before the page loads. */
  messageApi: MessageApiMock;
  /** The messenger screen, already opened. */
  messenger: MessengerPage;
}

/**
 * Project-wide `test`. Tests import this instead of '@playwright/test' so that
 * `messenger` and `messageApi` are available without any per-test boilerplate.
 *
 * Order matters: `messenger` depends on `messageApi`, so the route is always registered
 * before the first navigation and no request can slip through un-mocked.
 */
export const test = base.extend<Fixtures>({
  messageApi: async ({ page }, use) => {
    const api = new MessageApiMock(page);
    await api.install();
    await use(api);
  },

  messenger: async ({ page, messageApi: _messageApi }, use) => {
    const messenger = new MessengerPage(page);
    await messenger.goto();
    await use(messenger);
  },
});

export { expect };
