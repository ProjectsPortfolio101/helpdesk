# Template: Playwright spec

**Copy to:** `e2e/specs/<epic>/<ID>-<slug>.spec.ts` (for example `e2e/specs/cht/CHT-05-message-ordering.spec.ts`)
**Rules:** import `test` and `expect` only from `e2e/fixtures/test`. One test per `@ui`/`@a11y` scenario,
titled with the scenario title. Tags go in the `tag` option: the story ID, one level tag, and any of
`@a11y`, `@security`, `@smoke`. Link the GitHub issue with an `issue` annotation. Locate by role and
label; use web-first assertions; one `test.step` per Given, When and Then. No `waitForTimeout`.

```ts
// End-to-end: a visitor and an agent exchange chat messages in order. Story: CHT-05.
import { test, expect } from '../../fixtures/test';

test.describe('@CHT-05 Exchange messages in real time', () => {
  test(
    'Messages arrive in the order they were sent',
    {
      tag: ['@CHT-05', '@ui'],
      annotation: { type: 'issue', description: 'https://github.com/projectsportfolio101/helpdesk/issues/<n>' },
    },
    async ({ chat }) => {
      // `chat` opens two isolated browser contexts: an agent on the shared inbox and a visitor on the
      // demo store page.
      const { agent, visitor } = chat;

      await test.step('Given a visitor is in a chat with an agent', async () => {
        // The pre-chat form is off by default (CHT-02a): the chat starts with the first message.
        await visitor.widget.startChat({ message: 'Where is my order?' });
        await agent.inbox.acceptNextChat(); // accepts the offer; the chat opens beside the inbox list
      });

      await test.step('When the visitor sends three messages quickly', async () => {
        await visitor.widget.send('one');
        await visitor.widget.send('two');
        await visitor.widget.send('three');
      });

      await test.step('Then the agent sees them in the same order', async () => {
        await expect(agent.conversation.messages).toHaveText(['Where is my order?', 'one', 'two', 'three']);
      });
    },
  );

  test('The open chat has no accessibility violations', { tag: ['@CHT-05', '@a11y'] }, async ({ chat, axe }) => {
    await chat.visitor.widget.startChat({ message: 'Hello' });
    await chat.agent.inbox.acceptNextChat();
    expect(await axe(chat.agent.page)).toEqual([]);
  });
});
```
