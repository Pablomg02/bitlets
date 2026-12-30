# Working on Bitlets

Read `docs/design.md` for the rules of the game and `docs/architecture.md` for how the code fits together.

- English everywhere except the Spanish translation file.
- TypeScript, ES modules, run with `tsx` in development and bundled with esbuild. Use only erasable syntax (no `enum`, no parameter properties) and import with
  the `.ts` extension.
- `packages/shared` must stay free of DOM and Node APIs.
- Balance numbers live in `packages/shared/src/content.ts` and `economy.ts`. Never hard-code one elsewhere.
- Anything the server says to a player is a message code plus parameters, translated in the client.
- Simulation randomness goes through the room's seeded generator so tests can replay a match.
- Run `npm run check` before you push and paste the result in the pull request. GitHub Actions only runs by hand: do not add workflows
  that start on push, on pull requests or on a schedule.

## Working in parallel

Each issue names the paths it owns. Stay inside them, and open an issue if you need a change elsewhere. Use one git worktree per
task: `git worktree add ../bitlets-<task> -b feat/<task>`.
