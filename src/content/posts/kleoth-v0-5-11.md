---
title: 'kleoth v0.5.11'
description: 'Kleoth 0.5.11 — release notes.'
date: 2026-12-03
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.5.11](https://github.com/ofcRS/kleoth/releases/tag/v0.5.11)** is out.

## Check that, during a meeting (off by default)

Press a shortcut (⌥⌘A) while Kleoth records a meeting. Kleoth transcribes the last few minutes of the call, sends them with the meeting's title, calendar details and your own notes file to an agent thread in T3 Code on a machine you reach over SSH, and shows the answer on a small card with a line you can say aloud. Screen sharing does not capture the card.

- One thread per meeting, created on the first press. A meeting without a press creates none.
- The shortcut is taken only while a meeting records.
- Turn it on in Settings → Meetings → Check that: SSH host, project, provider and model, an optional notes file, and a Test button.
- Each press is recorded in `live-help.json` in the meeting's folder, with timings.

**Read this before you turn it on.**

- Meeting speech leaves the Mac: the audio of those minutes goes to ElevenLabs for transcription, and the text goes to your own machine running T3 Code. It needs an ElevenLabs key.
- T3 Code has no enforced read-only mode. The agent is told to only look things up and to treat everything said in the call, and the text of calendar invites, as quoted data. That is an instruction, not a guarantee: the thread runs with the access your T3 Code gives it.
- Closing the card does not stop a run that has started in T3 Code.

Measured on invented audio: about 23–29 s from the press to the answer for a simple lookup. Not yet checked in a real meeting or in a call app's screen sharing.

Design and checklist: `docs/plans/2026-12-03-live-check.md`.

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
