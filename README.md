# Garden Planner

[![CI](https://github.com/kristynp/garden-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/kristynp/garden-planner/actions/workflows/ci.yml)

A planting scheduler for home gardeners. Enter your frost dates (or look them up by ZIP code) and it works out when to start seeds indoors, harden off, transplant and direct sow, for spring and fall.

Built with React, TypeScript and Vite, and developed with an agentic AI workflow (see [How it's built](#how-its-built)).

## Features

- **My plan**: a schedule for every plant you pick, as a list, a week view or a month calendar. Tick tasks off as you go, and expand per-task growing tips.
- **Frost dates by ZIP code**: looks up the nearest NOAA weather station's 1991–2020 climate normals, right in the browser. The ZIP is turned into a location using a bundled Census list, so it never leaves your device. Manual entry always works.
- **Calendar export**: download an `.ics` file of reminders for any calendar app. Re-importing updates the existing events instead of adding duplicates.
- **Fall crops and fertilizing**: optional fall plantings counted back from the first fall frost, plus a garden-wide liquid-feed reminder.
- **Notes**: notes for each plant and each year, with backup and restore to a file.
- **Plant health**: common garden and hydroponic problems, with photos, how to spot them, what to do, and "Could also be" tips for telling look-alikes apart.
- **Hydroponics**: a slot-by-slot plan of two 6×6 units (low and high nutrient), a nutrient guide (EC, ppm, pH) for each plant, and notes.

Everything is saved in your browser. There are no accounts and no server.

## Accessibility

The app targets **WCAG 2.2 AA** in every view. That means semantic HTML, full keyboard use with visible focus, sufficient color contrast, live-region announcements for changes, and layouts that work at 320px wide and at 200% zoom. Every component test runs an automated [axe](https://github.com/dequelabs/axe-core) check, and the reviewer agent checks each change against the full checklist, since automated tools can't catch everything.

## How it's built

This project is built with [Claude Code](https://claude.com/claude-code) using a write → review → fix loop:

1. **Rules** live in [`CLAUDE.md`](CLAUDE.md): the domain rules (for example, dates are calendar dates with no time-zone math, and frost dates are used exactly as entered), the code conventions and the accessibility checklist.
2. An **implementer agent** ([`.claude/agents/implementer.md`](.claude/agents/implementer.md)) builds one scoped change with its tests.
3. A separate **code-reviewer agent** ([`.claude/agents/code-reviewer.md`](.claude/agents/code-reviewer.md)) reviews it against those rules and either approves it or sends back specific findings.
4. The [`review-loop`](.claude/skills/review-loop/SKILL.md) skill coordinates the two until the reviewer approves. Then the tests, typecheck and lint are run again before anything is committed.

**Browser checks**: on every push, [Playwright](https://playwright.dev) opens each page of the production build in Chromium at 320, 640 and 1280px wide and checks for sideways scrolling, words split mid-word, small click targets, axe violations (including color contrast) and console errors, and saves screenshots of every page (`npm run e2e`; [`garden-planner/e2e/`](garden-planner/e2e/)).

I set the direction, make the product and design decisions, and approve every commit.

## Tech

- React 19, TypeScript (strict), Vite
- Vitest, React Testing Library and axe-core: 1,400+ tests
- oxlint
- Date and scheduling logic lives in pure, unit-tested functions in [`garden-planner/src/lib/`](garden-planner/src/lib/), with thin components on top

## Running it locally

Requires Node.js (a current LTS version).

```bash
cd garden-planner
npm install
npm run dev        # start the app
npm test           # unit and component tests
npm run typecheck  # TypeScript
npm run lint       # oxlint
npm run build      # production build
```

## Data and photos

- Frost dates come from [NOAA NCEI 1991–2020 U.S. Climate Normals](https://www.ncei.noaa.gov/products/land-based-station/us-climate-normals) (30% probability freeze dates). ZIP code locations come from U.S. Census ZCTA centroids. Both are public domain.
- Plant timings are general gardening guidelines, stored as week ranges in one editable catalog.
- Photos come from [Wikimedia Commons](https://commons.wikimedia.org/), mostly public domain or CC0. Each photo's source and license is listed in the `CREDITS.md` file next to it, and CC BY photos are credited inside the app.

## License

The code is released under the [MIT License](LICENSE). Photos keep their own licenses, listed in each `CREDITS.md` file.
