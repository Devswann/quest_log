# Instructions for Codex and other coding agents

**Read [CLAUDE.md](CLAUDE.md) first.** It is the rulebook for every agent working in this repository: commands (pnpm only), code rules, folder layout, US English spelling. Everything in it applies to you. Then read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the brief you were handed in `docs/briefs/`.

## When you work from a brief

- **Stay inside the brief.** Build what it asks, on the branch it names. If something in it is unclear or seems wrong, choose the safest reading, note it in your report, and carry on; for a data-format or behavior question, stop and report instead of guessing.
- **Tests:** write only the tests the brief lists; the owner has agreed to those. Keeping existing tests passing is always required. Propose any other test in your report instead of writing it.
- **Leave your work uncommitted.** Do not commit, push, switch branches, merge or open pull requests: Claude reviews the changes in the working tree, commits them and opens the PR.
- **Check before reporting done:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, plus any check the brief names. These run inside the sandbox, so fix what fails before you finish. If a check can't run, say so and include the error; don't skip it silently.
- **Work within the sandbox; don't work around it.** You can write files in this project, run child processes and call a server you start on localhost. Stop any server you start, and delete its test data.
  - **No internet:** the packages a brief needs are already installed. If another seems necessary, stop and report.
  - **No writes to `.git` or outside the project.**
  - **No Docker:** edit the Docker files if the brief asks, but leave building and running containers to Claude.
- **Finish with a report:** what you built, which files changed, deviations from the brief and why, check results, and open questions.
