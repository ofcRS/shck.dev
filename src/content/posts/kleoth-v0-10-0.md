---
title: 'kleoth v0.10.0'
description: 'Kleoth 0.10.0 — release notes.'
date: 2026-12-23
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.10.0](https://github.com/ofcRS/kleoth/releases/tag/v0.10.0)** is out.


### Added

- A meeting says when it waits, what it is doing and why it failed, also after a restart.
- Failed transcriptions and summaries have Try Again, with a line saying what is sent and to whom.
- A meeting recorded without your microphone keeps saying so.
- A summary from an earlier transcript is marked, and after-meeting actions wait for a new one.
- If your AI changed since the page named it, nothing is sent until you click again.

### Changed

- Remove Transcription asks first.
- Settings and welcome texts are shorter and name who gets what.
- Action items are called tasks in the app.
- Lengths of an hour or more read "1h 10m".

### Fixed

- Quitting while a summary was being written lost the new transcript.
- A new title or speaker names given while a summary was being written were undone.
- A recording that could not start by shortcut now says why in the menu and the History window.
- Settings said the OpenRouter models listed are the ones your account's rules allow. Kleoth never reads those rules.
- The welcome window said that nothing leaves your Mac. It now names the AI that gets the transcript.
- Speakers keep their colour, and one without a name is Speaker 3.
- With Reduce Motion, the pill's bars follow your voice.

SHA-256: `fb6e363ee5118ab64fae339d1e169ba2382c23bec0bd9ab7654681f1ef03630e`


<!-- draft: edit me, set draft: false, merge to publish -->
