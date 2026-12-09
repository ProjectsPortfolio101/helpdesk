# Template: Playwright spec

**Copy to:** `e2e/specs/<epic>/<ID>-<slug>.spec.ts` (for example `e2e/specs/cht/CHT-05-message-ordering.spec.ts`)
**Rules:** import `test` and `expect` only from `e2e/fixtures/test`. One test per `@ui`/`@a11y` scenario,
titled with the scenario title. Tags go in the `tag` option: the story ID, one level tag, and any of
`@a11y`, `@security`, `@smoke`. Link the GitHub issue with an `issue` annotation. Locate by role and
label; use web-first assertions; one `test.step` per Given, When and Then. No `waitForTimeout`.

```ts
// End-to-end: a customer and an agent exchange chat messages in order. Story: CHT-05.
import { test, expect } from '../../fixtures/test';

test.describe('@CHT-05 Exchange messages in real time', () => {
  test(
    'Messages arrive in the order they were sent',
    {
      tag: ['@CHT-05', '@ui'],
      annotation: { type: 'issue', description: 'https://github.com/projectsportfolio101/helpdesk/issues/<n>' },
    },
    async ({ chat }) => {
      // `chat` opens two isolated browser contexts: an agent and a customer on the demo store page.
      const { agent, customer } = chat;

      await test.step('Given a customer is in a chat with an agent', async () => {
        await customer.widget.startChat({ name: 'Tom Example', email: 'tom@example.com' });
        await agent.inbox.acceptNextChat();
      });

      await test.step('When the customer sends three messages quickly', async () => {
        await customer.widget.send('one');
        await customer.widget.send('two');
        await customer.widget.send('three');
      });

      await test.step('Then the agent sees them in the same order', async () => {
        await expect(agent.chatPanel.messages).toHaveText(['one', 'two', 'three']);
      });
    },
  );

  test('The chat panel has no accessibility violations', { tag: ['@CHT-05', '@a11y'] }, async ({ chat, axe }) => {
    await chat.agent.inbox.acceptNextChat();
    expect(await axe(chat.agent.page)).toEqual([]);
  });
});
```
