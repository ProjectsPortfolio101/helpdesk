# Template: Playwright fixtures

**Copy to:** `e2e/fixtures/<name>.fixture.ts`, merged in `e2e/fixtures/test.ts`
**Rules:** specs import `test` and `expect` from `e2e/fixtures/test` and nothing else from Playwright.
Fixtures create what a test needs and clean it up after `use`. Every test gets fresh data from
factories (`@helpdesk/testing`), so tests run in parallel without sharing records.

```ts
// Single import point for specs: merges every fixture. Specs never import @playwright/test directly.
import { mergeTests } from '@playwright/test';
import { test as pages } from './pages.fixture';
import { test as tenants } from './tenants.fixture';
import { test as axe } from './axe.fixture';
import { test as chat } from './chat.fixture';

export const test = mergeTests(tenants, pages, axe, chat);
export { expect } from '@playwright/test';
```

```ts
// Fixture: two browser contexts for chat tests, an agent and a visitor. Stories: CHT-01 to CHT-13, WS-09.
import { test as base, type Page } from '@playwright/test';
import { InboxPage } from '../pages/agent/inbox.page';
import { ConversationPage } from '../pages/agent/conversation.page';
import { WidgetFrame } from '../pages/widget/widget.frame';
import { storageStateFor } from '../config/env';

interface ChatParties {
  agent: { page: Page; inbox: InboxPage; conversation: ConversationPage };
  visitor: { page: Page; widget: WidgetFrame };
}

/**
 * `chat`: an agent signed in to tenant A (saved storage state), on the shared inbox (WS-09), and an
 * anonymous visitor on tenant A's demo store page. Each has its own context, so cookies and sockets
 * never mix. A chat is a conversation, not a ticket: nothing here creates or expects a ticket.
 */
export const test = base.extend<{ chat: ChatParties }>({
  chat: async ({ browser }, use) => {
    const agentContext = await browser.newContext({ storageState: storageStateFor('agent', 'tenant-a') });
    const visitorContext = await browser.newContext(); // visitors have no cookies (PRV-05)
    const agentPage = await agentContext.newPage();
    const visitorPage = await visitorContext.newPage();

    const inbox = new InboxPage(agentPage);
    await inbox.goto();
    const widget = new WidgetFrame(visitorPage);
    await widget.openOnDemoStore('tenant-a');

    await use({
      agent: { page: agentPage, inbox, conversation: new ConversationPage(agentPage) },
      visitor: { page: visitorPage, widget },
    });

    await agentContext.close();
    await visitorContext.close();
  },
});
```

```ts
// Fixture: `axe(page)` returns WCAG 2.2 AA violations for the current page. Story: A11Y-05.
import { test as base, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const test = base.extend<{ axe: (page: Page) => Promise<unknown[]> }>({
  axe: async ({}, use) => {
    await use(async (page) => {
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      return results.violations;
    });
  },
});
```
