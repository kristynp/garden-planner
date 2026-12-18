# CLAUDE.md

Guidance for Claude Code in this repo. Everything here is loaded into every session, so keep it short: only rules that must always hold. Situational procedures belong in skills (`.claude/skills/`).

## Projects

- `garden-planner/`: the main project. A React + TypeScript (Vite) app that plans seed starting, hardening off and transplanting from a last frost date, with a calendar, calendar-file (.ics) reminders, and notes kept year to year.

## Commands (run inside `garden-planner/`)

```bash
npm run dev        # start the app locally
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript, no emit
npm run lint       # oxlint
npm run build      # production build
```

Node comes from nvm. If `npm` is not found, run `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"` first in the same command.

A change is not done until `npm test`, `npm run typecheck` and `npm run lint` all pass.

## Domain rules

- Every planting date is computed from frost dates the user enters: the **last spring frost** (required) and the **first fall frost** (optional, used for fall planting such as garlic). Never scrape, fetch or copy content from the Farmer's Almanac or other sites. Linking to their frost date lookup is fine.
- Two public-domain U.S. government sources are allowed, for filling in those dates from a ZIP code: a **bundled Census ZCTA centroid list** (turns a ZIP into a location in the browser, so the ZIP never leaves the device), and **NOAA NCEI 1991–2020 climate normals**, fetched live in the browser (30% probability freeze dates, the nearest temperature station). The looked-up dates fill the same fields; the user can still change them, and manual entry always works if the lookup fails.
- Plant and problem photos may come only from **Wikimedia Commons**, preferring files marked public domain or CC0. **CC BY** (any version, not BY-SA, NC or ND) is allowed when no good public-domain or CC0 photo exists; each CC BY photo must show a visible credit in the app (author, license, link to its Commons page). Download photos into the repo (never hot-link), keep them small, and record each file's source page, license and (for CC BY) author in its credits file.
- Use the frost dates **exactly as entered**: no safety buffer or other hidden adjustment. (The user decided to drop the earlier 14-day buffer; the plant timings' week ranges already give leeway.)
- Plant timings are stored as week ranges relative to a frost date (for example, start indoors 6 to 8 weeks before last frost) in one catalog file. The user can edit them. They are general gardening guidelines, not copied from any one source.
- Dates are calendar dates, not instants. Store them as `YYYY-MM-DD` strings and do date math without time zones, so a date never shifts by a day.

## Code conventions

- TypeScript strict mode. No `any`, no `@ts-ignore`.
- Date and scheduling logic lives in pure functions under `src/lib/`, with unit tests. Components stay thin.
- All persistence goes through one storage module (localStorage for now), so it can be swapped out later.
- Prefer small, focused files and plain readable code over clever abstractions.

## Accessibility (WCAG 2.2 AA, every view)

- Semantic HTML first (landmarks, one `h1`, headings in order, lists, tables for tabular data, real `<button>`/`<a>`). Use ARIA only when HTML can't express it.
- Every input has a visible `<label>`. Errors are text, tied to the field with `aria-describedby`, and never shown by color alone.
- Everything works by keyboard alone, in a logical order, with a clearly visible focus indicator.
- Contrast is at least 4.5:1 for text and 3:1 for UI parts and focus rings. Color is never the only way information is shown.
- Content that changes without a page load (schedule updates, warnings) is announced through a polite live region or status role.
- Layout works at 320px wide and at 200% zoom without horizontal scrolling. Click targets are at least 24×24px. Respect `prefers-reduced-motion`.
- Component tests include an automated axe check (via `vitest-axe` or similar). Axe can't catch everything, so the reviewer also checks the list above by reading the code.

## Workflow

- For any change bigger than a small fix, use the `review-loop` skill: an implementer agent writes the change, a code-reviewer agent reviews it, and they iterate until the reviewer approves.
- Don't commit or push unless the user asks.
- When finishing a task, briefly say which agents, skills or rules were used and why.

## Public repo

- This repo is public. Never commit personal details (real email addresses, phone numbers, street addresses, computer names, or personal documents). Commit only with the GitHub no-reply email.
- Git hooks in `.githooks/` enforce this before each commit (enable once per clone with `git config core.hooksPath .githooks`); patterns to block live in `.git/info/private-patterns`, which is never committed. CI re-checks commit emails after a push, as a backstop.
- A Claude Code hook blocks `git commit` until test, typecheck and lint pass.
