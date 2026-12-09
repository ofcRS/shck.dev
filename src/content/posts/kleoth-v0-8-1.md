---
title: 'kleoth v0.8.1'
description: 'Kleoth 0.8.1 — release notes.'
date: 2026-12-09
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.8.1](https://github.com/ofcRS/kleoth/releases/tag/v0.8.1)** is out.

### Fixed

- **Your settings are no longer lost when macOS doesn't let Kleoth read them.** Kleoth keeps its settings and API keys in one Keychain item, and after every update macOS asks once whether the new version may use it. Until now, if that question was denied, cancelled, or could not be shown (the Mac asleep or locked), Kleoth carried on as if it had no settings at all: it could open the welcome window again, and closing Settings or the welcome window then saved the defaults it was showing over your real ones — API keys, the local server's key, models and the meetings folder included. Now Kleoth never treats a settings item it can't read as empty, and saves nothing until it can read it. Settings says "Kleoth can't read its settings", with the reason and an Allow Access button that asks macOS again; the menu-bar popover says so too. If the question couldn't be shown or was interrupted, Kleoth asks again when the Mac wakes or is unlocked and when you come back to it; if you clicked Deny, only Allow Access asks again. A settings item Kleoth can read but not decode is left untouched, and Settings says how to start over. Once Kleoth can read its settings, every part of the app picks them up at once — no relaunch.
- **Kleoth no longer freezes while macOS asks about its settings.** The settings are read in the background, so the menu-bar item, the popover and recording work while the question is on screen (before, the whole app waited for an answer, for hours if nobody was there). Settings shows "Loading settings…" meanwhile.
- While Kleoth can't read its settings, you can still record a meeting (after the "Before you record" notice, whose answer counts until Kleoth quits and is saved once it can read them). It is saved in the meetings folder Kleoth last used; on the first launch after this update, which may not know it yet, in the one folder earlier versions left their marks on, or else in the default folder. Once Kleoth can read its settings, a meeting recorded meanwhile outside your meetings folder is moved into it (never over a folder of the same name: then it stays where it is and the menu-bar popover says where, with Show in Finder), finished if Kleoth quit or crashed while it recorded, and transcribed if automatic transcription is on. Everything that depends on your settings waits instead of guessing: dictation, call detection, automatic transcription, covers, Check that and the after-meeting actions stay off, nothing records a failure, and Transcribe or Summarize says why it can't run yet.
- If the Keychain refuses to save a change (it is locked, or its prompt was cancelled), Settings and the menu-bar popover now say "Your last change wasn't saved", with Try Again; Kleoth also tries once more when it quits.
- Closing Settings now saves only the fields you changed (a field you saved with Return and then changed back is saved too), and changing one model keeps every other model as stored.

Not yet checked: the new Settings and popover states by eye, and a denied or cancelled Keychain prompt on a real install.

**SHA-256** (`Kleoth-0.8.1.dmg`): `404464a74e236ac4178592b15bfae14713c4d0219117a1a1a5ba4f55322bd7e2`

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
