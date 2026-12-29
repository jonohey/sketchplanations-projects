# Agent notes

Context for Cloud Agents and other automated assistants working in this repo.

Experimental web projects — small playable demos, not the main Sketchplanations site. Each folder is its own project. Do not change the `sketchplanations` or `kit` Vercel projects from here; previews for this repo use the `sketchplanations-projects` Vercel project only.

## Before committing or opening a PR — pre-commit review

**Always** run the pre-commit review before committing, pushing or opening a PR. Review all changes before staging; fix issues found, and do not commit until this passes. Do not work from memory.

- **Necessity**: Every changed line should be needed and used. Remove dead code, unused imports, leftover debug code, and unused CSS.
- **Simplicity**: Refactor where it clearly improves readability, but avoid excessive abstraction — prefer understandable code over clever or over-optimised code.
- **Dependencies**: New imports and packages must be trusted, reliable, and justified. Avoid adding dependencies when a simple existing solution works. Most projects here are plain HTML/CSS/JS with no bundler; do not add a build step without a clear reason.
- **Performance**: Consider impact on page load, bundle size, images, fonts, and runtime work — roughly what a Chrome Lighthouse audit would flag. Flag regressions and fix or justify them.
- **Build**: If the changed project has a build, consider whether it will get substantially slower. If it will, ensure the trade-off is worthwhile.
- **SEO**: These are experiments (several are `noindex`). Still check titles, meta descriptions, headings, and link behaviour for the project you touched, and ensure nothing is negatively affected.
- **Tests**: Add coverage where appropriate — meaningful cases, not exhaustive edge-case sprawl. Run the project’s test script and ensure tests pass.
- **Removals**: Confirm deleted code only removes deliberately abandoned functionality. If a feature appears unused and removal wasn’t in the brief, ask before removing it.
- **Formatting**: If the changed project has a formatter, run it. Word Hunt and Echo Tower have none; do not add one just for a PR.
- **Best practice**: Check accessibility, error handling, security, and consistency with surrounding code.
- **CSS & styling**: New or changed CSS should be mobile-first, with behaviour checked on small viewports. If the project has colour schemes or dark mode, check those too. Typography should meet accessible contrast (WCAG AA) unless a deliberate subdued treatment is intended.

**Always report the review to the user in chat, before committing**, so they can see it happened. Never skip this, even when the review found nothing. Briefly cover each checklist item (what you checked), **what you changed as a result**, and anything flagged. If the review led to no changes, say so explicitly (e.g. “Review: no changes needed”).

### Local checks — run what the change can affect

Run the checks the change could plausibly break. Skip only what you can justify from the diff.

- **Always:** say which project folder you changed.
- **Tests:** skip only when every changed file is docs or agent config (`*.md`, `AGENTS.md`, `.cursor/`). Otherwise:
  - Word Hunt → `npm test` in `word-hunt/`
  - Echo Tower → `npm test` in `echo-tower/`
  - Ofman Quadrant → `npm run build` in `ofman-quadrant/app/` (no test script)
  - New site trial → `npm test` and `npm run build` in `new-site/`
  - First Godot game → no automated tests; sanity-check `first-game-test-1/index.html` still loads
- **Build:** Word Hunt and Echo Tower have no build. New site trial: `npm run build` in `new-site/` (Vercel runs it on every deploy, via the root `vercel.json`). Ofman Quadrant: `npm run build` in `ofman-quadrant/app/`.
- **Contrast:** Word Hunt colour work must keep `word-hunt/tests/themes.test.js` passing (WCAG AA).

**When unsure, run the check.** A skipped check must be one you can justify from the diff alone; if the change touches anything you can’t classify, or mixes docs with code, run the full set for that project.

Finish by summarising to the user what was checked, what was fixed, anything flagged, **and which checks you skipped and why**. Never skip the review itself because the change looks small; only the local command runs are scoped.

## Project config

- Repo: `jonohey/sketchplanations-projects`
- Default branch: `main`
- Vercel: `sketchplanations-projects` only — do not touch `sketchplanations` or `kit`
- Tests: per project (see above)
