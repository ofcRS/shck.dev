---
title: 'kleoth v0.12.0'
description: 'Kleoth 0.12.0 — release notes.'
date: 2026-12-24
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.12.0](https://github.com/ofcRS/kleoth/releases/tag/v0.12.0)** is out.


### Added

- Tasks can be ticked. The ticks are kept in `tasks.json` in the meeting's folder.
- Add to Reminders on a task, also with the automation off.
- A click on a time plays from there, and the page follows.
- Write the Summary Again. It sends the transcript to your AI.
- The answers of Check that are on the meeting's page.
- Copy Tasks, Transcript and Link.
- `kleoth show` and the MCP tools say which tasks are done. Connected AI apps can see it.

### Changed

- A meeting's page: summary, tasks, overview, what each person said, transcript, and the player at the bottom.
- Model, language, size, transcript versions and the cover's look are behind the info button.
- A click on a meeting's title renames it.
- Before a new summary, the page says what goes to your AI and which automations then run.
- The Reminders automation looks in all lists, so a task you moved is not added twice.
- Move to Trash on the page no longer asks.
- macOS may ask once for the Keychain after this update: click Always Allow.

### Fixed

- A transcript could be replaced without a copy after a failed new transcription.
- A Cloud transcription no longer starts when its result could not be saved (a locked file, a folder without write access).
- After a switch to another transcript version, `kleoth show --meta` and connected AI apps could name the wrong AI for its summary.
- A summary that can't be read no longer hides the transcript.
- A failed search in Reminders could add a task twice.
- Nothing more is added to Reminders after the time limit.
- A damaged `actions.json` crashed Kleoth.

SHA-256: `5b3660bf19477bf2ff1b64b5151003290b7674742ae745c37e6f14194836c616`


<!-- draft: edit me, set draft: false, merge to publish -->
