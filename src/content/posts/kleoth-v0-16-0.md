---
title: 'kleoth v0.16.0'
description: 'Kleoth 0.16.0 — release notes.'
date: 2026-12-26
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.16.0](https://github.com/ofcRS/kleoth/releases/tag/v0.16.0)** is out.


### Added

- A page for the running call: the time, both sides' sound, answers of Check that, and the summary from last time. Click the red strip over the list.
- Dictate from the menu bar.
- The menu bar icon shows when Kleoth is working and when something failed.
- With calendar access, Kleoth reads the event at the start of each recording for the call's title and people. Nothing new is sent.

### Changed

- The menu bar shows one notice at a time, the next event and the latest three meetings.
- Version and Check for Updates are in Settings → General.
- What went wrong in a screen recording stays with it, on its page.
- Stop waits at most 3 seconds for the calendar.
- `kleoth://summarize-latest` opens the window and says why when it can't start.
- After the update macOS asks for the Keychain once: click Always Allow.

### Fixed

- The level of a microphone with several channels was read from the first one only.
- A delete or a rename of speakers that failed is said over the list.

SHA-256: `779ea872010b79e567a0576057a72a579051ec208f08148a7151bcf64aa5a95f`


<!-- draft: edit me, set draft: false, merge to publish -->
