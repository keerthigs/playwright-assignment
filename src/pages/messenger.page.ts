import type { Locator, Page } from '@playwright/test';

/**
 * Page Object for the "Simple Messenger" screen.
 *
 * Rules this class follows:
 *  - It exposes locators (so tests can use web-first assertions on them) and user-level actions.
 *  - It contains NO assertions about business behaviour; those belong in the tests.
 *  - Locators are role/placeholder based (what a user perceives) rather than CSS ids, so
 *    markup refactors that keep the UI the same don't break the suite.
 */
export class MessengerPage {
  readonly heading: Locator;
  readonly messageInput: Locator;
  readonly sendButton: Locator;
  readonly messageList: Locator;
  readonly messages: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Simple Messenger' });
    // The input has no <label>/aria-label in the app, so the placeholder is the best user-facing handle.
    this.messageInput = page.getByPlaceholder('Type your message...');
    this.sendButton = page.getByRole('button', { name: 'Send' });
    this.messageList = page.getByRole('list');
    this.messages = this.messageList.getByRole('listitem');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await this.heading.waitFor();
  }

  async typeMessage(text: string): Promise<void> {
    await this.messageInput.fill(text);
  }

  async clickSend(): Promise<void> {
    await this.sendButton.click();
  }

  /** Full user flow: type the message, then click Send. */
  async sendMessage(text: string): Promise<void> {
    await this.typeMessage(text);
    await this.clickSend();
  }

  /** Simulates a user double-clicking Send (two clicks in quick succession). */
  async doubleClickSend(): Promise<void> {
    await this.sendButton.dblclick();
  }
}
