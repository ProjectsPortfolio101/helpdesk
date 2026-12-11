# Pending in blue, Waiting in purple

**Decided 11 Dec 2026: Mohsin chose T2, own soft badges (decision 26).** Applied in `DESIGN.md` 1.0 and `theme.css`.

The six colours in the table below are now tokens under the proposed names and hexes, and a badge has six variants
(`components.badge-pending` and `components.badge-waiting` are the new two). Accepted with the choice: under tritanopia
Pending / Solved (ΔE 19.5) and Open / Pending (ΔE 23.0) are the two closest pairs, both under the earlier worst figure
of 24.8, and the word on the badge always tells them apart. This is recorded here and is not a rule. Everything below
is kept as it was proposed and is no longer the text to follow.

Proposal, 11 Dec 2026 (ARCH-04b, issue #215, decision 25). Status when written: waiting for Mohsin's choice;
`DESIGN.md` and `theme.css` were unchanged, and the colours below were proposals, not tokens.

![Six statuses drawn three ways in the inbox, the ticket header and the customer panel, with contrast, colour-blind figures and cost](status-blue-purple.png)

| | What you see | New colours | The catch |
| --- | --- | --- | --- |
| **T1a**, dot only, on today's fills | Only the 8 px dot changes | 2 | Waiting and Due soon stay one amber badge; purple on amber is the faintest change on the sheet, and amber keeps two meanings |
| **T1b**, dot only, Waiting on grey | Pending, Waiting and Solved are one grey badge with three dots | 2 | A chat that waits for an agent is drawn as quietly as a solved ticket |
| **T2**, own soft badge | Each of the six is its own badge | 6 | Pending is as strong as Open, so decision 23 then covers Solved only |

**Should Waiting's fill become neutral in T1? Yes** (that is T1b): on amber only the dot separates Waiting from Due soon.

| Proposed token | Hex | OKLCH | WCAG 2.2 ratio, by script |
| --- | --- | --- | --- |
| `pending-dot` | `#2563EB` | `oklch(0.546 0.215 262.9)` | 4.72 on `secondary`, 4.24 on `pending` (needs 3) |
| `waiting-dot` | `#7E2998` | `oklch(0.459 0.180 317.0)` | 7.10 on `warning`, 7.21 on `secondary`, 6.79 on `waiting` (needs 3) |
| `pending`, `pending-foreground` (T2) | `#DBEAFE`, `#1E40AF` | `oklch(0.932 0.032 255.6)`, `oklch(0.424 0.181 265.6)` | word on fill 7.15 (needs 4.5) |
| `waiting`, `waiting-foreground` (T2) | `#FAE8FF`, `#701A75` | `oklch(0.952 0.036 318.9)`, `oklch(0.401 0.160 325.6)` | word on fill 8.62 (needs 4.5) |

In T1 the words keep today's pairs (6.92 on grey, 6.37 on amber). Due soon is untouched. The palette's own purple merges
with the blue under protanopia and deuteranopia (ΔE 6 to 13), so the purple is darker and redder than a palette step.

| Closest pair (Machado 2009, full severity, ΔE CIE76) | Protanopia | Deuteranopia | Tritanopia |
| --- | --- | --- | --- |
| Today (`9f23a7f`) | 27.9 Open / Overdue | 24.8 Waiting / Overdue | 25.3 Waiting / Overdue |
| T1a, T1b and T2 (identical) | 27.9 Open / Overdue | 24.8 Due soon / Overdue | **19.5 Pending / Solved** |

**Two pairs fall under today's worst figure (24.8), both under tritanopia, in every treatment.** Pending / Solved reaches
19.5 (today they share one badge, so it gains, but it becomes the closest pair). Open / Pending drops from 26.5 to 23.0, a
real loss. Another blue does not cure it: the best found in the blue hues reaches 24.0 against slate and is fully
saturated (`#0C24F5`). The other risks hold: blue against purple 27.9 and purple against
slate 28.4 in T1b and T2, 52.8 for both in T1a.

**Cost.** All three add two badge entries and reword four rules: `color-one-accent` ("There is no information colour"),
`color-meaning` ("Everything else is neutral"; the warning family covers "a chat that is waiting"), `color-status-map`
and `comp-badge`. Both rules are quoted in full on the sheet, with the wording after. T1 adds 2 colour tokens to today's
29, 2 roles rows and 2 contrast pairs; T2 adds 6, 4 and 4.

**Recommendation: T2.** It is the only one where a waiting chat stays as easy to find as today and amber means one thing
again. **Default if you have no preference: T2.** If the blue Pending badge is too loud, the middle is Pending as in T1 and
Waiting as in T2 (4 colours, not drawn, same colour-blind figures).

Assumptions: the token names; the badge padding and the panel's status badge are illustration; ΔE has no WCAG minimum;
tritanopia being the rarest kind is not sourced here; the system font stands in for Inter. Nothing changes for a screen
reader (the dot stays `aria-hidden`); not run, for test-engineer and axe. The HTML is a throwaway document, not code to copy.
