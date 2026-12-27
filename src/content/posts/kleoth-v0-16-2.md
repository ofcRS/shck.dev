---
title: 'kleoth v0.16.2'
description: 'Kleoth 0.16.2 — release notes.'
date: 2026-12-27
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.16.2](https://github.com/ofcRS/kleoth/releases/tag/v0.16.2)** is out.

### Fixed

- Meetings and screen recordings with a Bluetooth headset on macOS 27: starting stopped the app for 3 seconds and lost the first 3 seconds of the microphone.
- A meeting's two sides line up when the microphone starts late or changes during the call. Meetings recorded before stay as they are.
- When no microphone works during a recording, Kleoth keeps trying until one does.
- Dictation: a microphone that hadn't sent any sound yet could be dropped for one that wasn't ready, and lose what was said.

After the update macOS may ask for Keychain access: click Always Allow.

SHA-256: `062cc4ba40b3331c98d04539ad6a6a61d1872e283faa8ff67b6c55ee669b268d`


<!-- draft: edit me, set draft: false, merge to publish -->
