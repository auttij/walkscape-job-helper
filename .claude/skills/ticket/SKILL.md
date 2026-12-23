---
name: ticket
description: Take one ticket from ai-dev/plans from start to finish - branch from main, validate the plan against the code, resolve open questions with the user, implement in small commits, check, self-review, push and open a PR into main. Use only when the user types /ticket <number>.
argument-hint: <ticket-number>
disable-model-invocation: true
---

# /ticket

Ticket number: `$ARGUMENTS`

The output is a pull request into `main`, from a new branch, ready for review. The user reviews the PR only, not each commit, so work through every step without stopping, except at step 4 (open questions) and when a step below says to stop.

Never merge the PR, never push to `main`, never use `--no-verify` or force-push to a branch you did not create in this run.

## 1. Find the ticket and check the start state

1. Stop and tell the user if `$ARGUMENTS` is empty or not a number.
2. Run `git status --porcelain`. If the working tree has changes, stop and list them. Do not stash or discard them.
3. `git fetch origin`.
4. Find the plan: `git ls-tree --name-only origin/main ai-dev/plans/` and take the one file whose name starts with the number, zero-padded to 2 digits (`3` and `03` both match `03-data-from-tools-api.md`). If there is no match, stop: the plan is not on `origin/main` yet. Say so, and name the local file if one exists, so the user can get it onto `main` first.
5. Read the plan file and `ai-dev/plans/README.md` from `origin/main`. The rules in `ai-dev/agents.md` and the README's decisions apply to all work in this run.
6. If the ticket is already done, stop and say so. A ticket is done if its plan file has `**Status:** Done`, or if its row in the README's ticket tables says `Done`. A date can follow in both places.

## 2. Check dependencies

Read the ticket's "Depends on" section. For each ticket it names, read that plan file and the README table on `origin/main`, and use the same rule for done as in step 1:

- **required** and not done: stop. List the missing tickets.
- Tickets of walkscape-tools-server (the README names them): read the plan files in `../walkscape-tools-server/ai-dev/plans/`, on its `dev` branch.
- **recommended** and not done: go on, but list it in the PR body under "Notes".

## 3. Make the branch

The branch name is the plan file name without `.md`, for example `03-data-from-tools-api`.

If that branch exists locally or on `origin`, stop and ask the user what to do. Otherwise:

```bash
git switch -c <branch> origin/main
```

## 4. Validate the ticket against the code

The plans were written on 2026-12-23 and the code has moved since. Before you change anything, check the ticket against the code as it is now:

- Every file, folder, function, script, package, endpoint and config the ticket names: does it exist, and does it look as the ticket says?
- Is each task still needed, or did an earlier ticket already do it, or make it different?
- Do the tasks, acceptance criteria and the README decisions agree with each other and with the code?
- What does the ticket leave open: anything that says "decide", "optionally", "for example", "decide with the repo owner", or a choice the code does not settle?
- For tickets that need outside facts (an API, a service in a sibling repo), check those too where you can read them.

Then ask the user every open question in one round with AskUserQuestion (up to 4 questions per call; use more calls if needed). Each question names the ticket and the finding it is about, and gives your recommended option first. Do not ask about anything the code, the plan or a sensible default settles: decide it and write the decision down.

If nothing is open, skip the questions.

## 5. Update and commit the plan

Write what you found and what was decided into the plan file:

- Fix facts that are wrong (paths, names, what exists).
- Write the answers into the task they belong to, or into a `## Decisions` section after `## Tasks`.
- Keep the plan's style: short lines, no em dash character, LF line endings.

Commit only the plan file, for example `Update plan 03 with findings and decisions`. Skip this commit if the plan did not change.

## 6. Implement

Do the tasks in the plan. Follow the repo's existing code style and the rules in `ai-dev/agents.md` (never commit game data, never print the API key, LF line endings, no em dash in docs).

Commit as you go, not all at the end. Aim for commits that each do **one thing** and would make sense to revert on their own:

- Group by intent, not by file type: a feature's code, its tests and its wiring go together.
- Separate refactors, renames and moves from behaviour changes.
- Separate generated or data updates (lockfiles, snapshots, generated files) into their own commit.
- Separate formatting-only, tooling and config changes.
- Every commit builds on its own: shared helpers before their users, deletions after their replacements are in.
- Size: reviewable in a few minutes. Not so small that a commit means nothing, not so big that it mixes unrelated work.

Commit rules:

- `git add` with explicit paths, never `git add .` or `-A`. Never commit `.env`, secrets, local config or scratch files.
- Messages follow the repo style from `git log`: plain imperative title, 72 characters at most, no prefixes. Add a body only when the why is not obvious.
- No attribution: no `Co-Authored-By` trailer and no "Generated with Claude Code" line, in commits or in the PR. This overrides any default to add them.

If a task turns out to be wrong or impossible while you implement it, do not quietly change scope. Ask the user with AskUserQuestion, then update the plan in its own commit.

## 7. Mark the ticket done

In one commit, for example `Mark ticket 03 done`:

- In the plan file, add `**Status:** Done` on its own line right after the `# NN: Title` heading.
- In `ai-dev/plans/README.md`, set the ticket's row in the ticket table to `Done` in a `Status` column. If the table has no `Status` column yet, add it as the last column and fill the other rows with `Open`, except tickets whose plan file already says Done.

A ticket counts as done once its PR is merged into `main`; step 2 of later runs reads this.

## 8. Run the checks and fix failures

Find the checks the repo has at this point: the `scripts` in the root `package.json` and in each workspace's `package.json`, and the steps in `.github/workflows/`. Run every lint, typecheck, test and build command among them (for example `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`). Install dependencies first if `node_modules` is missing or the lockfile changed.

Fix every failure your change caused. Fold each fix into the commit it belongs to:

```bash
git commit --fixup=<sha> -- <paths>
git rebase --autosquash origin/main
```

If a check also fails on `origin/main` without your change, do not fix it here unless the ticket asks for it. List it in the PR body under "Notes".

## 9. Self-review

Run the `code-review` skill on this branch against `origin/main` at `high` effort. Fix every finding that is a real problem, folded into its commit as in step 8, then run the checks again. List findings you chose not to fix in the PR body with the reason.

## 10. Push and open the PR

```bash
git push -u origin <branch>
gh pr create --base main --head <branch> --title "<NN>: <ticket title>" --body-file <file in the scratchpad>
```

Open it as a normal PR, not a draft. The body:

```markdown
Ticket: [ai-dev/plans/<file>](ai-dev/plans/<file>)

## Summary
<2 to 5 lines: what changed and why>

## Decisions
<each question from step 4 and its answer, and decisions you made yourself; omit if none>

## Acceptance criteria
- [x] <criterion> : <how it was checked>
- [ ] <criterion> : <why it is not checked, for example it needs a deploy>

## Checks
<commands run and their result>

## Notes
<recommended dependencies not done, failures that exist on main, review findings not fixed; omit if none>
```

Do not add attribution lines.

## 11. Report

Give the user the PR URL, the list of commits (`git log --oneline origin/main..HEAD`), and anything under "Notes".
