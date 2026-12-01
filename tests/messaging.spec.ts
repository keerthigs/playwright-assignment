import { test, expect } from '../src/fixtures';
import type { MessageApiMock } from '../src/mocks/message-api.mock';

/**
 * Test conventions used in this file
 *  - Tags: @smoke = fast, must-pass-before-merge path. @negative = error / edge handling.
 *          @known-defect = documents a bug in the app under test (see the last describe block).
 *  - test.step() names the user-visible stages so the HTML report reads like the scenario.
 *  - No sleeps. Where a test must prove that "nothing happened" it uses either a request the
 *    test itself is holding (deterministic) or a follow-up action whose outcome proves it.
 */

test.describe('Send message - happy path', () => {
  test(
    'user types a message, clicks Send and the message appears in the list',
    { tag: '@smoke' },
    async ({ messenger }) => {
      const text = 'Hello from Playwright';

      await test.step('User types a message', async () => {
        await messenger.typeMessage(text);
        await expect(messenger.messageInput).toHaveValue(text);
      });

      await test.step('User clicks "Send"', async () => {
        await messenger.clickSend();
      });

      await test.step('Message appears in the message list and the input is cleared', async () => {
        await expect(messenger.messages).toHaveText([text]);
        await expect(messenger.messageInput).toHaveValue('');
      });
    },
  );

  test('posts the message as JSON to POST /api/send-message', async ({ messenger, messageApi }) => {
    await messenger.sendMessage('Contract check');
    await expect(messenger.messages).toHaveCount(1);

    expect(messageApi.requests).toHaveLength(1);
    expect(messageApi.requests[0]).toMatchObject({
      method: 'POST',
      contentType: 'application/json',
      body: { message: 'Contract check' },
    });
  });

  test('keeps multiple messages in the order they were sent', async ({ messenger }) => {
    const sent = ['first', 'second', 'third'];

    for (const text of sent) {
      await messenger.sendMessage(text);
      // Wait for each message to land before sending the next, so "order" means send order.
      await expect(messenger.messages).toHaveCount(sent.indexOf(text) + 1);
    }

    await expect(messenger.messages).toHaveText(sent);
  });

  test("displays the server's version of the message, not the raw input", async ({ messenger, messageApi }) => {
    // The app renders data.message from the response, so the server is the source of truth.
    messageApi.respondWith(({ message }) => ({ success: true, message: message.trim().toUpperCase() }));

    await messenger.sendMessage('  normalised by the server  ');

    await expect(messenger.messages).toHaveText(['NORMALISED BY THE SERVER']);
  });
});

test.describe('Send message - content handling', () => {
  const specialMessages = [
    { name: 'HTML markup', text: '<b>not bold</b>' },
    { name: 'a script-injection attempt', text: '<img src=x onerror="window.__xss = true">' },
    { name: 'quotes and backslashes', text: `He said "hi" and 'bye' \\ done` },
    { name: 'emoji', text: 'Great job 👍🎉' },
    { name: 'right-to-left text (Hebrew)', text: 'שלום עולם' },
    { name: 'a very long message (1,000 chars)', text: 'x'.repeat(1_000) },
  ];

  for (const { name, text } of specialMessages) {
    test(`renders ${name} as plain text`, async ({ messenger, page }) => {
      await messenger.sendMessage(text);

      await expect(messenger.messages).toHaveText([text]);
      // Rendered as text, never interpreted as markup: the <li> has no child elements...
      await expect(messenger.messages.locator('*')).toHaveCount(0);
      // ...and no injected handler ever ran.
      expect(await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss)).toBeUndefined();
    });
  }
});

test.describe('Send message - input validation', () => {
  test(
    'does not call the API or add a message when the input is empty',
    { tag: ['@smoke', '@negative'] },
    async ({ messenger, messageApi }) => {
      await test.step('Click Send with an empty input', async () => {
        await messenger.clickSend();
      });

      await test.step('Follow with a valid message', async () => {
        await messenger.sendMessage('real message');
        await expect(messenger.messages).toHaveText(['real message']);
      });

      // Because the valid request is already visible in the UI, any earlier request from the
      // empty click would be recorded by now - so this proves the empty click sent nothing.
      await test.step('Only the valid message ever reached the API', async () => {
        expect(messageApi.requests.map((r) => r.body.message)).toEqual(['real message']);
      });
    },
  );
});

test.describe('Send message - slow API', () => {
  test('shows the message only after the slow API responds', { tag: '@smoke' }, async ({ messenger, messageApi }) => {
    const respond = messageApi.hold();

    await test.step('User sends a message while the API is slow', async () => {
      await messenger.sendMessage('patience');
      await messageApi.waitForRequests(1);
    });

    await test.step('While the request is pending the list stays empty and the text is kept', async () => {
      await expect(messenger.messages).toHaveCount(0);
      await expect(messenger.messageInput).toHaveValue('patience');
    });

    await test.step('API finally responds - message appears and the input clears', async () => {
      respond();
      await expect(messenger.messages).toHaveText(['patience']);
      await expect(messenger.messageInput).toHaveValue('');
    });
  });
});

test.describe('Send message - API failures', () => {
  const failures = [
    { name: 'the API rejects the message (HTTP 422, success: false)', arrange: (api: MessageApiMock) => api.reject() },
    { name: 'the server errors (HTTP 500, non-JSON body)', arrange: (api: MessageApiMock) => api.serverError() },
    { name: 'the network drops the request', arrange: (api: MessageApiMock) => api.networkError() },
  ];

  for (const { name, arrange } of failures) {
    test(
      `keeps the text and lets the user retry when ${name}`,
      { tag: '@negative' },
      async ({ messenger, messageApi }) => {
        const text = 'please deliver me';
        arrange(messageApi);

        await test.step('Send fails: nothing is added to the list', async () => {
          await messenger.sendMessage(text);
          await messageApi.waitForCompleted(1);
          await expect(messenger.messages).toHaveCount(0);
        });

        await test.step('Service recovers; user clicks Send again WITHOUT retyping', async () => {
          // Retrying without retyping proves the failed attempt did not wipe the user's text.
          messageApi.succeed();
          await messenger.clickSend();
        });

        await test.step('Message is delivered exactly once and the input clears', async () => {
          await expect(messenger.messages).toHaveText([text]);
          await expect(messenger.messageInput).toHaveValue('');
          expect(messageApi.requests.map((r) => r.body.message)).toEqual([text, text]);
        });
      },
    );
  }
});

/**
 * Known defects in the app under test.
 *
 * These assert the behaviour a user would reasonably expect and are marked test.fail():
 * the suite stays green while the defect exists, and goes RED the day it is fixed - the cue
 * to delete the test.fail() line and promote the test to a normal regression test.
 * (The expectations are the author's assumptions; there is no spec for this dummy app.)
 */
test.describe('Known defects in the app under test', () => {
  test(
    'a fast double-click on Send delivers the message once',
    { tag: '@known-defect' },
    async ({ messenger, messageApi, page }) => {
      test.fail(true, 'Defect: the input is only cleared after the response, so a double-click sends twice');
      const respond = messageApi.hold();

      await messenger.typeMessage('click click');
      await messenger.doubleClickSend();
      await messageApi.waitForRequests(1);
      // A "nothing else happens" assertion has no positive signal to wait for, so use one short,
      // bounded observation window to let a (buggy) second request arrive.
      await page.waitForTimeout(300);
      respond();

      await expect(messenger.messages.first()).toBeVisible();
      expect(messageApi.requests).toHaveLength(1);
      await expect(messenger.messages).toHaveCount(1, { timeout: 1_000 });
    },
  );

  test(
    'a whitespace-only message is not sent',
    { tag: ['@known-defect', '@negative'] },
    async ({ messenger, messageApi }) => {
      test.fail(true, 'Defect: the guard is `if (!message)`, so "   " is truthy and gets sent');

      await messenger.sendMessage('   ');
      await messenger.sendMessage('real message');

      await expect(messenger.messages).toHaveText(['real message'], { timeout: 1_000 });
      expect(messageApi.requests.map((r) => r.body.message)).toEqual(['real message']);
    },
  );
});
