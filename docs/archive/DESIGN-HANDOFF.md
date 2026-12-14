> Archived: this work is finished. Don't run this prompt again.

# Design handoff prompt for Claude Code

Paste everything below the line into Claude Code, opened in this repository.
Or just tell Claude Code: "Read DESIGN-HANDOFF.md and follow the prompt in it."

---

Let's give the AI Advisor app a major visual upgrade: make it look amazing, feel interactive and use motion creatively, without breaking anything that works. Explain things in plain English as you go.

## Start here
1. Read CLAUDE.md and HANDOFF.md and follow their rules (explain before changing files, ask before installing anything, keep it simple, work on a branch, merge only when I say so).
2. Open every page (index, planner, transfer, career, whatif, resume, gap, radar, friends, ask) at phone and laptop sizes. Tell me in a few sentences what works and what looks weakest today.

## What must not break
- All features, page logic, the engine files (*-engine.js) and the data/ files stay as they are. This is a design change, not a feature change.
- Saved data: the student's profile lives in localStorage under "advisorProfile". Don't rename it or change its shape. Every existing user's data must still load.
- Keep every id, name and class that the scripts use. If you must change markup, update the script that reads it and test the page.
- It stays a plain HTML, CSS and JavaScript site on GitHub Pages: no build tools or frameworks.

## Step 1: propose 3 visual directions (wait for my pick)
For each direction, give a name, mood, color palette (hex codes), font pairing from Google Fonts, motion style and one signature visual idea. Build them as one simple preview page (design-preview.html) so I can see them side by side on my phone. Ideas to consider:
- "The Path": a winding trail graphic that runs through the app. Semesters are milestones on it, it fills in as credits grow, and a "you are here" marker shows progress.
- A palette inspired by the ocean and sunrise on Oahu's North Shore, or anything bolder you think fits students.
Don't use BYU or BYU–Hawaii logos, seals or official branding. Add a small footer line: "Not affiliated with BYU or BYU–Hawaii."

## Step 2: design system
Once I pick a direction, rebuild styles.css around it: color, type and spacing variables; buttons, inputs, cards, tables, badges (for counts / maybe / doesn't count), empty states and loading states. Make every page use it consistently.

## Step 3: navigation and layout
Ten links in one row is a lot. Group them (for example Plan: Profile, Planner, Transfer, What If; Career: Timeline, Résumé, Job Gap, Radar; Together: Friends, Ask), and on phones use a bottom tab bar with a "More" menu. Show me the plan before building it.

## Step 4: graphics
- Icons: one open-source SVG set (Lucide or Phosphor), used the same way everywhere.
- Illustrations: prefer hand-made SVGs in the chosen style so everything matches. If you use outside art (for example unDraw or LottieFiles), check each license and list it in assets/CREDITS.md.
- Canva: if you can use Canva tools, make a simple logo and brand kit there. If not, tell me exactly what to make in Canva and how to export it (SVG or PNG). Build the logo only from fonts and basic shapes, not Canva stock graphics, since Canva's license doesn't allow stock elements in logos. Put all assets in /assets, optimized (SVG or WebP).

## Step 5: motion and interaction
Motion should explain and reward, not distract:
- Smooth page-to-page transitions (CSS cross-document View Transitions, which need no library).
- Numbers that count up (credits, costs), the path drawing itself in as progress grows, cards that ease in, and smooth reordering when the plan changes.
- Clear feedback: a "Saved ✓" animation, tap and hover states, a small celebration when a plan is complete or a class is marked "counts."
- Start with CSS. If something needs a library, GSAP is free (including its plugins, such as ScrollTrigger, DrawSVG and Flip). Ask me before adding it, pin the version, and load it only on pages that use it.
- Respect "reduce motion": when a phone or computer has it on, show everything instantly with no movement.

## Pulling designs from GitHub
- You may use open-source designs from GitHub, but only ones whose license allows reuse (MIT, ISC or Apache 2.0). If a project has no license, don't copy it. Record each source and its license in assets/CREDITS.md.
- Only use plain HTML, CSS and JavaScript versions. Skip anything that needs React, Tailwind or a build step.
- Pick one base and borrow a few pieces, rather than mixing many styles. Good candidates: Open Props (design values, easings, animations), Uiverse (plain-CSS buttons, toggles, loaders) and Web Awesome (accessible tabs, menus and drawers from a CDN). Ask me before adding any of them, and explain why.
- Restyle anything you pull to match our chosen direction, and check for clashing ids or class names.
- Load from a pinned CDN version, or copy only the code you need. Don't copy whole repositories into the project.

## Quality bar
- Phone first, 48px tap targets, visible keyboard focus, WCAG AA color contrast, labels on every input.
- Fast on a phone: keep added images, fonts and scripts small, and tell me the total added weight.
- Test every page at phone and laptop sizes with a sample profile, and check that an existing saved profile still loads.

## How to work
- Use one branch (design/visual-refresh) and go step by step. After each step, show me what changed (screenshots if you can) and wait for my OK.
- When it's done, list what changed, anything you weren't sure about, and remind me to save my progress to GitHub. Commit, push and merge only when I say so.
