# Delegation brief template (Mohsin, 10 Dec 2026)

The default format for every brief the orchestrator gives a sub-agent. It follows the method of the
"dragon prompt" Mohsin uses as his reference for image prompts. That prompt describes the finished
image so concretely, in the image model's own vocabulary, that nothing is left to guess: subject first,
then form, material, exact colours, setting, light and finish. A brief does the same for its reader.
It describes the finished work so concretely, in that agent's own vocabulary, that the agent never has
to guess and never has to ask.

## How to write one

- **Paint the finished result first.** Do not open with a list of steps. Say who will use the output
  and what they can do with it once it exists.
- **Use the reader's vocabulary:**
  - a researcher: sources, dates, evidence, confidence;
  - an architect: records, invariants, transactions, failure modes;
  - a designer: regions, tokens, states, contrast;
  - a developer: files, scenarios, tests, commands;
  - a reviewer: the commit, the criteria, the verdict.
- **Give facts, not pointers to facts.** State the decisions the agent needs (values, names, limits)
  in the brief, so it does not rebuild them from several documents. Then name the master copy by exact
  ref (`origin/main:<path>`, `origin/plan/<phase>:<path>`) for anything longer.
- **Specify the deliverable part by part:** sizes, sections, states, counts, and where each file
  goes. A deliverable without a number or a test is not finished being specified.
- **No metaphors or decoration.** Every sentence either describes the output or constrains it.
- **Paste, never paraphrase.** Acceptance criteria and the story file go in verbatim.
- **Keep the agent's lane in view.** Say which paths it writes, what it must escalate rather than
  decide, and anything known to be stale that it will read.

## The skeleton

```markdown
<ID>, issue #<n>, branch `<branch>` from `origin/main`. <Model> · budget about $<x>.
<Parallel note if another agent runs at the same time: its branch and files, "do not touch">.

<One paragraph: what the finished work is, who uses it, and what they can do with it, in the
reader's vocabulary.>

**<The facts the agent needs>** (the target model, the decisions, the approved values), stated
plainly, each with its source.

**Deliverables, part by part:**
1. <file or part>: <exact contents, sizes, states, counts>.
2. ...

**Rules:** <quality bar, accessibility, tenant isolation, what to escalate rather than decide, known
stale sources to distrust>.

**Finish:**
- **Location:** <paths>; you write only under <lane paths>.
- **Commit and push after each item:** after each <item>, so that an interruption loses at most one.
  Your worktree is cleaned up automatically. Drafts and notes go to `<session scratchpad>/<agent>/`.
- **The PR:** a draft PR titled `<ID>: <title>`. Its body starts with `Closes #<n>` and carries a
  table whose header contains `| Scenario`. Do not mark it ready.
- **Budget:** spend about $<x>. If you're running short, stop, push, and list what remains.

**Return, in this order:**
1. your forecast (what you expect to be challenged, or what you expect the reader to choose);
2. the branch and PR;
3. the files changed;
4. <task-specific items>;
5. open questions, each with options and a recommendation;
6. what you left out and why.

---

## Story file (issue #<n> body, verbatim)

<pasted issue body>
```

## Before sending, check

- [ ] The opening paragraph describes the finished output, not the steps.
- [ ] Every number the agent needs is in the brief.
- [ ] The story file is pasted verbatim, with the issue number, the branch and the lane.
- [ ] "Commit and push after each item" and the scratchpad path are there.
- [ ] Known risks and known stale sources are named.
- [ ] The return list starts with a forecast.
