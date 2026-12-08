# Notes on Vercel's design.md

Source: https://vercel.com/design.md (read 8 Dec 2026 through a fetch tool; this workspace's network
policy blocks downloading the raw file, so this is a summary, not a copy). Open the link for the
original. Vercel's file is a skill file called "vercel-brand-guidelines" (version 2.3.0) for making
Vercel-branded reports, marketing pages, slides and social graphics.

## Structure worth copying

- **Audience first:** who sees it, what they must decide, and the evidence behind the answer.
- **One shared visual system** (type, palette, grid, logo), then **rules per canvas** (page, slide,
  1200x630 link preview).
- **Implementation notes** for existing projects (published `vbg-*` CSS classes).
- **Anti-patterns** list and an **accessibility** section (landmarks, semantic tables, WCAG AA,
  reflow).

## Values it sets (for comparison, not for us to copy)

| Area | Vercel's rule |
| --- | --- |
| Colour | Monochrome by default. Light: background #FFFFFF, secondary #FAFAFA, text #171717, secondary text #4D4D4D, hairline #EAEAEA. Dark: #000000, text #EDEDED, secondary #A1A1A1, hairline #2E2E2E. Colour only for state, action or data, always with a non-colour cue. |
| Type | Geist Sans for nearly everything, Geist Mono only for code and IDs. Weights 400 body, 450 headings, 500 labels. Body 16/24 px, compact 14/20, labels 13/18. Tighter tracking as size grows. |
| Spacing | 4 px base: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, then 96 and 120. Small gaps within a group, larger between groups. Each level at least 1.5x the one below. |
| Shape | Radius 6 px controls, 8 px surfaces, pills only for marketing actions. 1 px hairlines, used sparingly. No shadows. |
| Grid | 12 columns desktop, 6 tablet, 4 mobile. Prose spans 6 to 7 columns. |
| Motion | Default to stillness. Animate only to explain a change, keep continuity or confirm an action. Respect reduced motion. No bounce, parallax or pulsing. |
| Voice | Sentence-case headings, no all-caps eyebrows, em dashes, gradients, glows or hype words. |

## What we take from it

The format and the discipline, not the look. Our `DESIGN.md` will carry our own tokens once the
UI/UX journey reaches step 3.
