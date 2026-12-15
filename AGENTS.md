# Instructions for Codex and other coding agents

**Read [CLAUDE.md](CLAUDE.md) first.** It is the rulebook for every agent working in this repository: commands (pnpm only), code rules, folder layout, US English spelling. Everything in it applies to you. Then read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the brief you were handed in `docs/briefs/`.

## When you work from a brief

- **Stay inside the brief.** Build what it asks, on the branch it names. If something in it is unclear or seems wrong, choose the safest reading, note it in your report, and carry on; for a data-format or behavior question, stop and report instead of guessing.
- **Tests:** write only the tests the brief lists; the owner has agreed to those. Keeping existing tests passing is always required. Propose any other test in your report instead of writing it.
- **Commit, don't publish.** Commit your work on the brief's branch in small, clearly described commits. Do not push, merge, rebase shared branches or open pull requests: Claude reviews your work first and opens the PR.
- **Check before reporting done:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, plus any check the brief names. If a check can't run in your environment, say so; don't skip it silently.
- **Finish with a report:** what you built, which files changed, deviations from the brief and why, check results, and open questions.
