---
title: 'kleoth v0.7.2'
description: 'Kleoth 0.7.2 — release notes.'
date: 2026-12-07
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.7.2](https://github.com/ofcRS/kleoth/releases/tag/v0.7.2)** is out.

## A meeting that starts in silence is saved again

0.7.1 had a bug: a side of a meeting whose first moments were silent (usually the other side, before anyone speaks) could not be turned into its `.m4a` when the meeting stopped. The meeting was left with `system.recording.aac` or `mic.recording.aac` in its folder and History said "No audio found … to transcribe". The audio was never lost.

- These files are now finished whatever they start with. The next time Kleoth opens, it finishes the meetings 0.7.1 left this way.
- A meeting with one side not finished yet is no longer transcribed from the other side alone. A meeting 0.7.1 transcribed from one side is transcribed again once its other side is finished (with auto-transcribe on), or says so.
- A side that can never be read is set aside as `*.recording.damaged.aac` and named on the meeting; the meeting goes on with the other side.
- If a folder holds both `mic.m4a` and `mic.recording.aac`, Kleoth keeps the longer one and writes over nothing.

Not yet checked: the app by eye, and a real meeting stopped through the fixed path.

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
