---
name: AI Academic & Career Advisor
description: A calm, dark planner with one bright card per page that says what to do next.
colors:
  ground: "#24111C"
  panel: "#341A29"
  edge: "#5A3549"
  field: "#A57C92"
  text: "#FFF3EC"
  soft-text: "#DDBDCB"
  sky: "#A6D3FF"
  sky-deep: "#2B5C92"
  coral: "#FF8A69"
  coral-deep: "#B04633"
  pink: "#FFB0D0"
  pink-deep: "#9A3A68"
  butter: "#FFD56B"
  mint: "#A9E5C0"
  no: "#FF9D92"
typography:
  display:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 900
    lineHeight: 1.14
  headline:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    lineHeight: 1.14
  title:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 800
    lineHeight: 1.14
  body:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.45
  label:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  card: "26px"
  small: "16px"
  field: "14px"
  badge: "10px"
spacing:
  base: "16px"
  tap: "48px"
components:
  button-primary:
    backgroundColor: "{colors.text}"
    textColor: "{colors.ground}"
    rounded: "{rounded.small}"
    height: "48px"
  lead-card:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ground}"
    rounded: "{rounded.card}"
  card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
---

# Design System: AI Academic & Career Advisor

One look for every page, set in `css/styles.css`. My Path (`index.html`) is the model.
Nothing here is official: never use BYU or BYU–Hawaii logos, seals or branding.

## The idea
A student opens the app to find out what to do next. So each page is quiet and dark, with **one bright
card** holding the thing to do, and everything else waiting on calmer panels below it.

## Rules
1. **One bright card per page.** It takes the section's color. If two cards are bright, one is wrong.
   In a stack, the open one is the bright one.
2. **Color means where you are.** Plan is sky, Career is coral, Together is pink, Ask is cream.
   Set it with the class on `<body>`: `plan`, `career`, `together` or `ask-page`.
3. **Butter yellow means a warning or "maybe", and nothing else.** Mint means done or "counts".
   Every status shows its word, never color alone.
4. **The useful part first.** On phones: the bright card, then numbers, then settings, then "How this works".
   One clear thing to do shows without scrolling on a 390 x 660 screen.
5. **Fold the explanation, never the warning.** Reasons and rules can sit behind one tap. Anything that
   changes a decision, a source or official wording stays in the page.
6. **No typing where a tap would do.**

## Colors
- Ground `#24111C`, panels `#341A29`, thin lines `#5A3549`, outlines of fields `#A57C92`.
- Text `#FFF3EC`, secondary text `#DDBDCB`. On a bright card, text is the ground color.
- Each section has a bright color for the open card and a deep one for closed cards in a stack.
- All text passes 4.5:1 contrast, and field outlines pass 3:1.

## Type
Nunito everywhere, 500 to 900. Page titles are 32px on phones and 44px on laptops. Supporting text is
15px or larger, because small text is harder to read on dark. Numbers line up (tabular).
The résumé sheet is the exception: white paper, black Georgia, exactly as it prints.

## Layout
- **Phones:** one column, up to 430px, with the menu floating at the bottom.
- **Laptops (960px and up):** the menu on the left and two columns. The left column holds the bright card.
  When the right side would hold only notes, use one centered column 720 wide with the notes underneath (`.cols.one`).
- Fits every width from 320 to 1440 with no sideways scrolling. Anything you tap is at least 44px tall.

## Parts
- **Card** (`.card`): a panel. Add `.lead` for the bright one, `.quiet` for text with no panel.
- **Stack** (`.stack`): semesters and dates overlap like My Path's steps. Only the first starts open.
- **Fold** (`.details-summary`): a line with an arrow. One step is open at a time in Career Timeline.
- **Menu** (`.dock`): My Path, Planner, Transfer (or What If for students who are staying), Career and More,
  with Ask beside it. It's solid, so page text never shows behind the labels.
- **Buttons** (`.btn`): filled for the main action, outlined for the rest. One filled button per card.
- **Notice** (`.notice`): a panel; `.warning` adds a butter outline.
- **Badges** (`.badge`, `.tag`): Counts, Maybe, Doesn't count, Official, Tip.

## Motion
Under 0.4 seconds, and only to show that something changed. Confetti is only for something the student
just did. "Reduce motion" turns all of it off.
