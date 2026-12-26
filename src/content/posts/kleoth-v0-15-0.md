---
title: 'kleoth v0.15.0'
description: 'Kleoth 0.15.0 — release notes.'
date: 2026-12-26
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.15.0](https://github.com/ofcRS/kleoth/releases/tag/v0.15.0)** is out.


### Added

- ⌘K searches meetings, what was said, summaries and tasks, dictations and screen recordings. Return opens the meeting at the found words.
- ⌘F searches in the open meeting, with a count and arrows. ⌘G goes to the next.

### Changed

- The search field in the meetings list opens ⌘K. Show All puts all meetings found into the list.
- After the update macOS asks for the Keychain once: click Always Allow.

### Fixed

- A new title could be lost when a summary finished while you typed, or when you quit.
- Scrolling with an ordinary mouse wheel didn't always stop the page from following the player.
- Going to a far turn in a three-hour meeting took up to 21 seconds. It takes about one.
- A title that waited for a missing disk no longer replaces a newer one.
- Transcribe on another selection was ignored while the AI's status loaded.

### Known

- A three-hour meeting is slow to open. The window can stall for a few seconds.

SHA-256: `8e48985c39192a8daed22825305fb734f2e92a602bf6728fc3bc97cb169c5c73`


<!-- draft: edit me, set draft: false, merge to publish -->
