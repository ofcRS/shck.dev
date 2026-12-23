---
title: 'kleoth v0.11.0'
description: 'Kleoth 0.11.0 — release notes.'
date: 2026-12-23
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.11.0](https://github.com/ofcRS/kleoth/releases/tag/v0.11.0)** is out.


### Added

- Settings → Permissions shows what macOS allows, and General has your name.
- The Overview in Settings also shows covers, dictation and macOS permissions.

### Changed

- Settings has eight pages, and the window can be made higher (macOS 15 and later).
- Settings pages moved: Accounts and AI Apps are now AI and Keys, and After a Meeting is now Automations.
- macOS may ask once for the Keychain after the update: click Always Allow.
- Summary model, personal context and covers are on Summaries, after-meeting actions on Automations, keys, AI apps and usage on AI and Keys, and the microphone on General.
- Settings: details of how something works are behind How this works.
- Agent, webhook, command, prompt, and names and spellings (the personal dictionary) are edited in their own small window.
- The meetings folder is chosen, not typed.
- Turning on dictation without an ElevenLabs key asks for it.
- A pasted key is saved when you leave the field.

### Removed

- Settings' buttons that opened History or the recordings folder. The menu and History have them.

### Fixed

- The agent's connection can be changed when Check that is off.
- A model typed for one AI could be saved for another.
- A server address that can't be used replaced the stored one with the default.

SHA-256: `429afb1dba8996e8895e20d3a7fcdd0a4d9781d5f76312df040185e5147921aa`


<!-- draft: edit me, set draft: false, merge to publish -->
