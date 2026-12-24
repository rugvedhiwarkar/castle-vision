# Top bar navigation and a three-column game review

Proposed and agreed with the owner on 2026-11-15, as written (top bar for the whole app, the menu names below, the
evaluation bar on the coach's side, the foldable sidebar groups removed). Built the same day. The owner asked for a layout in the spirit of Lichess: the
menu in a top bar instead of the sidebar, which leaves the full width to the page, and a game review with the moves on
the left, the board in the middle and the coach with the evaluation bar on the right.

Lichess is the model for the idea only. Its code (AGPL) and look are not copied; everything is built from our own
components and theme.

## Why

- The sidebar takes 236px (68px collapsed) of every page's width, while board pages run out of **height**, not width.
  A top bar costs about 52px of height and gives back all the width.
- On a wide screen the game review now leaves empty space on both sides of the board. Three columns use it: moves left,
  board centre, coach right, with no scrolling.

## Part 1: the top bar (whole app)

**Wide screens (from 900px):** one bar, sticky at the top, frosted like the other panels.

```
[♖ castle vision]  Train ▾  Play  Analyse ▾  Plan            [search later]  [avatar ▾]
```

- **Logo:** goes Home (as the sidebar's brand does now).
- **Train ▾:** Coordinates, Puzzles (with its six pages: Puzzles, Themes, Storm, Dashboard, Blunder puzzles,
  Woodpecker), Courses, Endgames. The menu opens on hover and on click, and with the keyboard (Enter, arrows, Escape),
  like the puzzle flyout today. Each entry keeps its icon and one-line description.
- **Play:** a plain link (one page).
- **Analyse ▾:** Your games, Analysis board, Opening explorer, Your stats.
- **Plan:** the training plan, a plain link.
- **Avatar ▾ (right):** the profile's name, Profile, Preferences, Send feedback.
- The current section is underlined in the accent colour, as the active sidebar entry is highlighted now.

**Narrow screens (under 900px):** unchanged in spirit. The top bar shows the logo and a menu button, which opens the
same groups as a drawer.

**What goes away:** the sidebar, its collapse button and `[` shortcut, and the foldable sidebar groups added today
(they have nothing to fold in a top bar). Their stored settings (`ui.sidebar.collapsed`, `ui.sidebar.foldedGroups`) are
removed with a storage migration, so no stale keys stay behind.

**Every other page** keeps its layout and gains the sidebar's width. Pages that size their board as `100dvh - Npx` move
to the shell's `--shell-block` (added today), so they fit the window exactly under the new bar. That is 17 stylesheets;
each page is checked on screen.

## Part 2: the three-column game review

**From about 1100px wide** (two columns below that, as today; stacked on phones):

```
┌ moves ─────────┐ ┌ board ─────────────────┐ ┌ coach ──────────────┐
│ White vs Black │ │                        │▐│ Viktor + bubble     │
│ result · date  │ │                        │▐│ [‹][   Next   ]     │
│ 1. e4    e5    │ │        board           │▐│ [Explain][Best]...  │
│ 2. Nc3   Bc5   │ │                        │▐│                     │
│ ...            │ │                        │▐│ evaluation graph    │
│ [⏮][‹][›][⏭][⇅] │ └────────────────────────┘ │ [Analyse]           │
└────────────────┘    evaluation bar ▐        └─────────────────────┘
```

- **Left (about 260px):** the game header, the move list filling the height, the move buttons under it.
- **Centre:** the board, as large as the window's height allows, with the vertical **evaluation bar** beside it (the
  analysis board's existing `EvalBar`), on the coach's side.
- **Right (about 360px):** the coach card with its fixed button bar, the evaluation graph and Analyse.
- **The summary screen** (before Start review) uses the same columns: the mark summary and game ratings in the right
  column, the moves on the left.
- All three columns are the window's height; only the move list (and a long summary) scrolls inside its column.

## Order of work, and checks

1. Top bar and menus, drawer on narrow screens, removal of the sidebar and its stores (with migration). Tests for the
   menu's keyboard handling and the section matching.
2. Every page checked under the new bar, moving `100dvh - Npx` sizes to `--shell-block`.
3. The three-column review, with the evaluation bar.
4. Contrast check of the new bar across all themes (the existing theme test), `npm run check`, and every page checked
   in the app at 1366 × 768, 1920 × 1080, the browser pane, tablet and phone sizes.

Each step is its own commit, so the app works between them.

## Decisions for the owner

1. **Top bar for the whole app** (as above), or keep the sidebar and only make the review three columns?
2. **Menu names:** Train, Play, Analyse and Plan, with Home behind the logo. Anything to rename or move?
3. **Evaluation bar side:** beside the board on the coach's side (right), or on the left as on Lichess?
4. **Remove the foldable sidebar groups** built earlier today, since a top bar has no groups to fold?

## Phones (2026-12-24)

The drawer below 900px is gone. Narrow screens have five tabs along the bottom, and training screens a slim bar of their
own in place of both bars, with the coach over the board; see "Phones" in CLAUDE.md.
