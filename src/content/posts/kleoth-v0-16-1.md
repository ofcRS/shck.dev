---
title: 'kleoth v0.16.1'
description: 'Kleoth 0.16.1 — release notes.'
date: 2026-12-27
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.16.1](https://github.com/ofcRS/kleoth/releases/tag/v0.16.1)** is out.

### Fixed

- Dictation with a Bluetooth headset on macOS 27: the microphone opened 3 seconds late when another app was using the headset's microphone, so short dictations were dropped and longer ones lost their first 3 seconds.
- A dictation held for over a second that recorded nothing says so; it used to close without a word.
- When the microphone changes during a dictation, the old one goes on until the new one works. If more than 0.3 seconds are missing, Kleoth says that only part was recorded.

SHA-256: `4b5241127a5e3d51f46234fdb65c02580731d7c27b7848e48b219539012967c1`


<!-- draft: edit me, set draft: false, merge to publish -->
