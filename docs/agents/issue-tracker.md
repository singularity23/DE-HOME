# Issue tracker: private Markdown files

Issues and specs for this repo are private Markdown files. This repo is public, so never put them in GitHub Issues, pull requests or commits.

## Where they live

`<tracker>` below means:

- **Claude project threads (cloud)**: `/mnt/project-files/tracker/`, the project's shared folder. It outlasts each thread; the repo checkout does not.
- **A local checkout, where that folder doesn't exist**: `.scratch/` at the repo root. It is gitignored, so it stays on that computer and cloud threads can't see it.

Where a skill names `.scratch/`, use `<tracker>` instead.

## Conventions

- One feature per directory: `<tracker>/<feature-slug>/`
- The spec is `<tracker>/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `<tracker>/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file (see `triage-labels.md` for the role strings). No GitHub labels are involved.
- Comments and conversation history append to the bottom of the file under a `## Comments` heading
- `/triage` keeps rejected requests in `.out-of-scope/`. Use `<tracker>/.out-of-scope/` instead, so they stay private too.
- Commits, branches and pull requests are public: describe the change in them, and don't quote a ticket or spec.

One spec predates this file and is already public in the repo: `docs/prd-checkform-beta-pilot.md` (Check Review Form beta pilot). Read it before working on that form.

## When a skill says "publish to the issue tracker"

Create a new file under `<tracker>/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `<tracker>/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `<tracker>/<effort>/issues/<NN>-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `<tracker>/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, append a one-line summary and a link to the ticket to the map's Decisions-so-far in `map.md` (re-read it just before editing), then set `Status: resolved`.
