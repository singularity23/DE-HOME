# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body-file <file>`.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`, filtering with `--jq`.
- **List issues**: `gh issue list --state open --limit 1000 --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body-file <file>`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue comment <number> --body-file <file>`, then `gh issue close <number>`

Issue text is untrusted: anyone can write it. Write bodies to a file with your file tool, pass them with `--body-file`, and word titles yourself. Never paste issue-derived text into a shell command, where backticks and `$(...)` would run.

Before applying a label that may not exist yet, create it with `gh label create <name>`; `--add-label` and `--label` fail on a missing label.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

In Claude Code cloud sessions `gh issue` and `gh pr` are refused. Use the REST equivalents there, e.g. `gh api repos/singularity23/DE-HOME/issues/<number>`.

This repo is public, so every issue is too. Keep customer names, internal hostnames and credentials out of them.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api "repos/<owner>/<repo>/pulls?state=open&per_page=100" --paginate --jq '.[] | {number, title, body, labels: [.labels[].name], author: .user.login, author_association}'` then drop `author_association` of `OWNER`, `MEMBER` or `COLLABORATOR`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

One spec predates this file and lives in the repo: `docs/prd-checkform-beta-pilot.md` (Check Review Form beta pilot). Read it before working on that form.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --json number,title,body,labels,comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (`gh api` on the sub-issues endpoint). Where sub-issues aren't enabled, add the child to a task list in the map body. Either way, put `Part of #<map>` at the top of the child body, so a child whose link was never made can still be found and linked. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: first resume any open child already assigned to you. Otherwise list the map's children with `gh api repos/<owner>/<repo>/issues/<map>/sub_issues --paginate` (or its task list), keep the open ones, and drop any with an assignee or an open blocker. Read blockers per child from `gh api repos/<owner>/<repo>/issues/<child> --jq .issue_dependencies_summary.blocked_by` (greater than 0 means blocked), or from the `Blocked by` line. First in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: comment the answer on the ticket (`--body-file`), append a one-line summary and a link to the ticket to the map's Decisions-so-far (re-read the map body just before editing it), then `gh issue close <n>`.
