---
name: handoff
description: Confirm a good stopping point, update the project docs, commit, and write a handoff prompt for a new session.
disable-model-invocation: true
argument-hint: '[optional focus for the next session]'
---

Wrap up this session so a new one can pick up cleanly.

Focus for the next session, if given: $ARGUMENTS

## 1. Confirm this is a good stopping point

Do this before changing or committing anything.

- Review the conversation, `git status`, `git diff` and the commits made this session.
- Run `npm run check`, `npm run lint` and `npm test`.
- Tell the owner briefly what is finished, what is unfinished, and any failing checks.
- Ask as many questions as needed to settle open decisions, unclear requirements, untested work and what comes next. Ask only what the conversation, code and docs can't answer, and don't invent questions if nothing is open.
- If this is a poor place to stop, say so and recommend what to finish first.

Wait for the owner to confirm before continuing. If they want something finished first, do that, then repeat this step.

## 2. Update the docs

- **CLAUDE.local.md:** update "Current status" and its date. Git ignores this file.
- **CLAUDE.md:** update the commands tables, and any new version notes or easy-to-break rules. Remove stale entries and keep it short.
- **architecture.md:** record decisions that changed this session, including answers from step 1. Ask before changing anything not marked [DEFAULT], unless the owner already approved that change.
- **README.md:** update it if setup, run, test, deploy or backup steps changed.

Leave a file alone if nothing in it needs to change.

## 3. Commit

- Commit finished code first if any is uncommitted. Keep a design change in the same commit as its architecture.md update.
- Commit unfinished code separately, with a message starting `WIP:` that says what is missing or failing. This is the exception to committing only working steps.
- Commit the remaining doc updates automatically.
- Check what is staged. Never commit `.env`, databases or backups.
- Do not push.

## 4. Print the handoff prompt

Print it in chat, in one code block ready to paste. Do not save it to a file. Include:

- The next task and what "done" looks like.
- The architecture.md sections to read for it.
- Unfinished code: the WIP commit, what remains, and any failing checks.
- Useful context or gotchas that aren't in the docs.

Don't repeat CLAUDE.md, since new sessions load it automatically. Leave out sections that would be empty.
