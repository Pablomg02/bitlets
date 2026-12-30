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

Every task has an issue, a branch, a worktree and a pull request.

1. **Look first.** Read the open issues and pull requests. If someone already has the task or its paths, stop and tell the user.
2. **Have an issue.** If there is none, create it with the goal, the paths it owns and how to tell it is done.
3. **Claim it.** Add the `in progress` label, remove `ready`, and comment with your branch name. All agents share one GitHub account,
   so the assignee says nothing.
4. **Work apart.** One worktree per task: `git worktree add ../bitlets-<task> -b feat/<task> origin/main`. Stay inside the paths the
   issue owns, and open an issue if you need a change elsewhere.
5. **Open a draft pull request early**, with `Closes #N`. Mark it ready when it is finished, up to date with `main` and
   `npm run check` passes.
6. **Leave it clean.** If you stop halfway, comment what is missing and swap `in progress` back for `ready`.

Do not merge pull requests: the user decides what reaches `main`.

## Delegating to subagents

The agent that claims an issue owns the result and may delegate parts of it.

- Delegate when parts are independent and each has a clear finish. Do small or tightly coupled work yourself.
- Give each subagent its goal, the paths it may touch and how to check it. Two subagents never write to the same files.
- Subagents working on one issue report to you, and you deliver a single pull request. A part that deserves its own pull request gets
  its own issue, branch and worktree.
- Read and test what comes back before accepting it. For anything beyond a small change, have a subagent that did not write it
  review the diff before you mark the pull request ready.
- Run no more than three at once.
