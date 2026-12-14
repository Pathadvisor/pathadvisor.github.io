---
name: AI Academic & Career Advisor
description: A friendly, board-game-flavored planner that walks a student from freshman year to a first job.
colors:
  graphite-ink: "#1C1F24"
  paper: "#F3F3F1"
  surface: "#FFFFFF"
  muted-graphite: "#4E535C"
  rule-gray: "#C9CAC5"
  tangerine: "#FF8F57"
  tangerine-soft: "#FFE3D3"
  mint-counts: "#BEE6DC"
  butter-maybe: "#F8E09A"
  coral-no: "#F5AFA6"
  counts-text: "#1E6B58"
  maybe-text: "#7A5800"
  no-text: "#A63222"
  butter-soft: "#FCF2D2"
  tip-gray: "#E8E8E5"
  have-green: "#2E9C7F"
  error-red: "#B3261E"
typography:
  display:
    fontFamily: "Unbounded, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 800
    lineHeight: 1.1
  headline:
    fontFamily: "Unbounded, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Unbounded, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.2
  stat:
    fontFamily: "Unbounded, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.1
    fontFeature: "tnum"
  body:
    fontFamily: "DM Sans, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "DM Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.4
rounded:
  sm: "12px"
  md: "16px"
  button: "14px"
  pill: "999px"
spacing:
  base: "16px"
  tap: "48px"
components:
  button-primary:
    backgroundColor: "{colors.graphite-ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.button}"
    padding: "10px 20px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.button}"
    padding: "10px 20px"
    height: "48px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.md}"
    padding: "20px 16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "48px"
  badge-counts:
    backgroundColor: "{colors.mint-counts}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-maybe:
    backgroundColor: "{colors.butter-maybe}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-no:
    backgroundColor: "{colors.coral-no}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  nav-current:
    backgroundColor: "{colors.tangerine}"
    textColor: "{colors.graphite-ink}"
    rounded: "{rounded.sm}"
---

# Design System: AI Academic & Career Advisor

<!-- Captured from css/styles.css and assets/ by /impeccable document (scan mode).
     The North Star name and mood words below are inferred from the code
     ("Level Up" look, board-game art) because the run was fully automatic;
     change them if they don't fit. -->

## Overview
**Creative North Star: "The Level Up Board"**

College is a board game the student is already playing: every semester is a tile, the token moves forward, and the finish line is a first job. The interface is the board itself: chunky graphite outlines, cards that sit on the table with a hard offset shadow, and one tangerine token that always says "you are here". It should feel like a friendly, well-made tabletop game, never a school portal or a bank dashboard.

The look stays playful in shape and serious in content. Official facts (catalogs, transfer rules, costs) are shown plainly in DM Sans; the personality lives in the Unbounded headings, the slight tilt of badges, the springy press of buttons and the hand-drawn art. Color carries meaning first (counts, maybe, doesn't count) and decoration second.

**Key Characteristics:**
- Graphite outlines (2–2.5px) on every card, button, input and badge.
- Hard offset shadows (4px, 2px small) in graphite: objects on a game table, not floating glass.
- One tangerine highlight for "where you are" and focus; never used as text color.
- Status shown by word plus color (Counts, Maybe, Doesn't count), never color alone.
- Phone first: 48px tap targets, bottom tab bar on phones, sticky sidebar at 960px and up.

## Colors
A warm-neutral board (paper and white) drawn in graphite, with one tangerine token and three soft status fills.

### Primary
- **Graphite Ink** (#1C1F24): all text, every outline and every shadow; also the primary button fill.
- **Tangerine** (#FF8F57): the "you are here" token: current tab or sidebar item, checked boxes, focus glow on inputs, toggles' arrow discs, confetti. Always paired with graphite text.
- **Soft Tangerine** (#FFE3D3): changed or active states (a class being edited, the selected import source, the résumé check-in card, text selection).

### Secondary (status)
- **Mint Counts** (#BEE6DC) with **Counts Text** (#1E6B58): a class that counts at BYU.
- **Butter Maybe** (#F8E09A) with **Maybe Text** (#7A5800) and **Butter Soft** (#FCF2D2): needs checking; gentle warnings.
- **Coral No** (#F5AFA6) with **No Text** (#A63222): doesn't count.
- **Have Green** (#2E9C7F): marker for skills the student already has.
- **Error Red** (#B3261E): form errors and the Remove button's text.

### Neutral
- **Paper** (#F3F3F1): page background.
- **Surface** (#FFFFFF): cards, inputs, header.
- **Muted Graphite** (#4E535C): hints, labels inside stats, secondary text (passes AA on white and paper).
- **Rule Gray** (#C9CAC5): thin lines inside tables only.
- **Tip Gray** (#E8E8E5): neutral tags.

### Named Rules
**The One Token Rule.** Tangerine marks exactly one "you are here" per group (one current tab, one selected option). If two things are tangerine side by side, one of them is wrong.

**The Word-and-Color Rule.** Every status color ships with its word. A mint, butter or coral fill without "Counts", "Maybe" or "Doesn't count" next to it is a bug.

## Typography
**Display Font:** Unbounded (700–800), a wide, rounded geometric face that gives headings their game-box personality.
**Body Font:** DM Sans (400 and 700), calm and very readable on phones for long official explanations.

### Hierarchy
- **Display** (Unbounded 800, 1.75rem on phones / 2.5rem from 768px, line-height 1.1): page titles (h1) only.
- **Headline** (Unbounded 700, 1.25rem / 1.375rem): card headings (h2).
- **Title** (Unbounded 700, 1.0625rem): sub-headings (h3).
- **Stat** (Unbounded 800, 1.75rem / 2rem, tabular numbers): summary numbers; a smaller 1.125–1.25rem version for dates and words.
- **Body** (DM Sans 400, 17px, line-height 1.55): everything else; long text stays inside the 720–800px column.
- **Label** (DM Sans 700, 0.875–0.9375rem): form labels, badges, buttons, tab labels; hints in Muted Graphite at 0.875rem.

## Layout
- One centered column (max 720px; 800px beside the sidebar), 16px side padding.
- Phones and tablets: fixed bottom tab bar (Profile, Planner, Transfer, Career, More); More opens a grouped sheet (Plan / Career / Together).
- 960px and up: a 272px sticky left sidebar with the same grouped menu; the tab bar disappears.
- Page header is white with a graphite bottom edge; pages with summary numbers let the stat cards straddle that edge (the line shows outside the cards, not between them).
- Cards stack with 20px between them; form rows use two equal columns that never overflow (`minmax(0, 1fr)`).
- Breakpoints: 360px (smallest tweaks), 768px (bigger type), 960px (sidebar).

## Elevation & Depth
Flat colors lifted by hard, unblurred graphite shadows: every object sits on the table, offset down and to the right.

**Shadow Vocabulary**
- `4px 4px 0 #1C1F24`: cards, stat cards, primary-size buttons, notices.
- `2px 2px 0 #1C1F24`: small buttons, badges, tags, the current nav item.
- `5px 5px 0` on hover (mouse only): buttons lift by 1px.
- `1px 1px 0` while pressed: buttons push down 3px into the table.
- `4px 4px 0 #FF8F57`: input focus glow (tangerine); `4px 4px 0 #F5AFA6` for invalid inputs.

**The Table Rule.** Shadows are never blurred, colored for decoration, or used without an outline. If something casts a shadow, it also has a graphite border.

## Shapes
- Rounded but not bubbly: 16px cards, 14px buttons, 12px inputs and small panels, full pills for badges.
- Badges tilt −2° like stickers placed by hand.
- Dashed graphite dividers (2px) separate items inside a card; thin Rule Gray lines only inside tables.
- Hand-drawn SVG art (logo mark, game board, empty class list, load error) uses the same outline weight and palette.

## Components
**Buttons**: chunky and tactile.
- Primary: graphite fill, white text; Secondary: white fill, graphite text; Danger: white fill, error-red text; Small: 6px 14px with the small shadow.
- All: 48px tall minimum, 2.5px outline, 14px corners, 700 weight; lift on hover, press on tap, 50% opacity when disabled.

**Cards**: the board's tiles. White, 2.5px outline, 16px corners, 4px shadow, 20px/16px padding; they slide up softly on page load (reduced-motion off).

**Stat cards**: summary numbers in Unbounded with a muted label; Transfer's three totals fill with their status colors.

**Inputs and selects**: white, 2px outline, 12px corners, 48px tall; labels always visible above; tangerine offset glow on focus; selects use a drawn chevron. The file picker's button matches a small secondary button.

**Badges and tags**: pill stickers tilted −2° with a word inside (Counts, Maybe, Doesn't count, Official, Tip, Check schedule).

**Navigation**: bottom tab bar with Lucide icons; the current tab is a tangerine tile with a small shadow. The sidebar marks the current page the same way.

**Fold toggles**: "Show more" lines with a tangerine arrow disc that turns 90° when opened.

**Save toast**: "Saved ✓" pops above the tab bar and fades.

**Signature: the game board**: the hand-drawn board on setup cards and the logo's rising tiles and token.

## Do's and Don'ts
### Do:
- **Do** outline every card, button, input and badge in graphite (#1C1F24, 2–2.5px).
- **Do** use hard offset shadows only (4px or 2px, no blur) in graphite.
- **Do** keep tangerine (#FF8F57) for "you are here", checked and focus states, with graphite text on it.
- **Do** pair every status color with its word.
- **Do** keep tap targets at 48px and test at 360–375px wide.
- **Do** turn off motion and confetti when "reduce motion" is on.

### Don't:
- **Don't** blur shadows, add glows for decoration, or use glass effects.
- **Don't** use tangerine as a text color or for more than one "current" item in a group.
- **Don't** add gradients or gradient text.
- **Don't** use BYU or BYU–Hawaii logos, seals or official branding.
- **Don't** set long official explanations in Unbounded; it is for headings and numbers.
