---
title: 'kleoth v0.5.14'
description: 'Kleoth 0.5.14 — release notes.'
date: 2026-12-04
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.5.14](https://github.com/ofcRS/kleoth/releases/tag/v0.5.14)** is out.

## Check that: a prepared thread and the whole meeting

Two additions to Check that, both opt-in. If you turned Check that on in 0.5.11–0.5.13, both stay off after this update until you switch them on in Settings → Meetings → Check that. Turning Check that on from now on turns both on, with their switches shown there.

**Prepare when the recording starts.** Twenty seconds into a recording, Kleoth starts the meeting's thread in T3 Code with the meeting's title, invite and your notes file. The agent reads the project's threads, notes, docs and code on the topic, and runs no queries. Your first press is then a quick follow-up instead of a new thread. This creates one thread for every meeting you record.

**Transcribe in the background.** Kleoth transcribes the meeting in pieces of about two and a half minutes while it records, cut at pauses, and keeps the text on the Mac. A press sends everything the agent has not heard yet, from the start of the meeting, instead of only the last five minutes, and waits only for the minutes since the last piece. With this on, the meeting's audio goes to ElevenLabs all through the recording, not only when you press.

Either runs only while a press could work: the SSH host and project set, an ElevenLabs key, and a shortcut that is not the recording one.

Measured on invented audio: a press about 15–35 s, the first one included once the preparation is done. Not yet checked in a real meeting.

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
