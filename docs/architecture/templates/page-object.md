# Template: page object

**Copy to:** `e2e/pages/<surface>/<name>.page.ts` (surfaces: `agent`, `admin`, `portal`, `help`, `widget`, `components`)
**Rules:** a class per screen or reusable region; file kebab-case, class PascalCase with a `Page` suffix.
Locators are role- and label-based and defined once as readonly properties. Methods are user actions
named in the user's words. **No assertions** in page objects; specs assert. No strings that the
product translates are hard-coded twice: take them from `@helpdesk/i18n` messages.

```ts
// Page object for the agent inbox (WS-01) and accepting chats (CHT-09).
import type { Locator, Page } from '@playwright/test';
import { messages } from '../../utils/messages';

/** The agent inbox: the live queue, filters and incoming chat offers. */
export class InboxPage {
  readonly queue: Locator;
  readonly chatOffer: Locator;

  constructor(private readonly page: Page) {
    this.queue = page.getByRole('table', { name: messages.agent.inbox.queueLabel });
    this.chatOffer = page.getByRole('alertdialog', { name: messages.agent.chat.offerTitle });
  }

  /** Opens the inbox for the signed-in agent (storage state comes from the setup project). */
  async goto(): Promise<void> {
    await this.page.goto('/agent/inbox');
  }

  /** Accepts the next chat offer; waits for the offer to appear (web-first, no sleeps). */
  async acceptNextChat(): Promise<void> {
    await this.chatOffer.getByRole('button', { name: messages.agent.chat.accept }).click();
  }

  /** Row locator for a ticket by its number, for specs to assert on. */
  row(ticketNumber: number): Locator {
    return this.queue.getByRole('row', { name: new RegExp(`#${ticketNumber}\\b`) });
  }
}
```
