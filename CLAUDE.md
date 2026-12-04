# CLAUDE.md

Guidance for Claude Code in this repo. Everything here is loaded into every session, so keep it short: only rules that must always hold. Situational procedures belong in skills (`.claude/skills/`).

## Projects

- `garden-planner/`: the main project. A React + TypeScript (Vite) app that plans seed starting, hardening off and transplanting from a last frost date, with a calendar, calendar-file (.ics) reminders, and notes kept year to year.
- `main.js`: an unrelated hello-world sandbox (`node main.js`).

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
- Apply a **safety buffer** to both dates, toward the cold side: the last spring frost moves later and the first fall frost moves earlier (default 14 days, roughly treating zone 6a as 5b). It must be user-editable and shown in the UI, never hidden.
- Plant timings are stored as week ranges relative to a frost date (for example, start indoors 6 to 8 weeks before last frost) in one catalog file. The user can edit them. They are general gardening guidelines, not copied from any one source.
- Dates are calendar dates, not instants. Store them as `YYYY-MM-DD` strings and do date math without time zones, so a date never shifts by a day.

## Code conventions

- TypeScript strict mode. No `any`, no `@ts-ignore`.
- Date and scheduling logic lives in pure functions under `src/lib/`, with unit tests. Components stay thin.
- All persistence goes through one storage module (localStorage for now), so it can be swapped out later.
- Prefer small, focused files and plain readable code over clever abstractions.

## Workflow

- For any change bigger than a small fix, use the `review-loop` skill: an implementer agent writes the change, a code-reviewer agent reviews it, and they iterate until the reviewer approves.
- Don't commit or push unless the user asks.
- The user is learning agentic coding. When finishing a task, briefly say which agents, skills or rules were used and why.
