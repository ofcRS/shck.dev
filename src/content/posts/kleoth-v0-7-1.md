---
title: 'kleoth v0.7.1'
description: 'Kleoth 0.7.1 — release notes.'
date: 2026-12-07
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.7.1](https://github.com/ofcRS/kleoth/releases/tag/v0.7.1)** is out.

## A quit or a crash no longer loses a meeting

- **Quitting while a meeting records.** Before, quitting Kleoth (⌘Q, Quit in the menu, logging out, restarting) left the meeting's audio unreadable. Now the quit stops the meeting and saves it first, as the stop button would. Nothing is transcribed on the way out; with auto-transcribe on, the meeting is transcribed the next time Kleoth opens. The combined `meeting.m4a` of a meeting longer than about 7 minutes is built at the next launch. Quit in the menu asks first while a meeting records.
- **A crash or a force quit.** Each side of a meeting is now written in a form that stays readable if the app stops suddenly, and becomes the usual `mic.m4a` and `system.m4a` at stop. The next time Kleoth opens, it finishes any meeting left unfinished. If part of a recording is damaged, Kleoth keeps everything around it and keeps the original file beside the meeting.
- With the Kleoth folder synced between Macs, a meeting another Mac is recording is never touched on this one.
- Meetings cut short by a quit or a crash in 0.7.0 or earlier cannot be repaired by Kleoth. History now says so instead of "AudioError error 0".

Not yet checked: a real quit, logout or force quit of the running app, a real microphone or headset through the new files, and a power cut (audio the Mac had not yet written to disk can be missing).

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
