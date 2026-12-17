---
title: 'kleoth v0.9.0'
description: 'Kleoth 0.9.0 — release notes.'
date: 2026-12-17
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.9.0](https://github.com/ofcRS/kleoth/releases/tag/v0.9.0)** is out.

### Changed

- **Covers now send product, project, customer and brand names to the image engine.** Kleoth checks each scene for the names of the meeting's participants and takes out any it finds. If you have covers turned on, this applies from this version on, without asking again: to show what a meeting was about, the scene that goes to the image engine (OpenAI through Codex, or OpenRouter; a local server keeps it on your Mac) can name the meeting's products, projects, customers, companies and brands, and three of the looks can draw one into the picture. Before, it was free of names. To keep names on your Mac, set Settings → Meetings → Covers to a local server, or to Off. When the check finds a participant's name, Kleoth asks for the scene once more, then takes out any name still in it before anything is drawn. Only the meeting's participants are checked: someone who was only talked about can still be named, and the check can miss a spelling. A team or a mailing list in the invite does not count as a person, so a word like iOS stays in the picture. The provider that writes the scene, the one that writes your summaries, now reads the whole summary and the action items for it, not just the TL;DR and the start of the overview. A meeting that looks personal still gets no picture.
- **Meeting covers show what the meeting was about.** The four soft styles, which made every cover look the same, are gone. There are six looks now: Free hand (one topic, anything goes), One set (the main topic in the middle, the others around it), One set with words, One story (one scene in which the other topics act on the main one), Film poster and Brand world. Each meeting gets one at random, never one of the last two, and the covers of the meetings around it are taken into account so that neighbours differ; Settings → Meetings → Covers → Look can pin one, and New Cover offers all six. Covers you already have stay as they are. A pinned old style reads as Random.
- `kleoth illustrate --style` takes `random`, `free-hand`, `one-set`, `one-set-words`, `one-story`, `film-poster` or `brand-world`, or a look's name as Settings shows it ("One set with words"), in any case.

### Added

- **Rate a cover, and say what you like.** Under a new cover on the meeting page: one to five stars, then two optional fields, "What do you like?" and "What don't you like?". Stars alone are enough; Not now puts the question away for that cover (Rate This Cover… in the cover's menu brings it back). A look you rate well comes up more often and a badly rated one less, though none disappears. What you write goes to your summary provider when it writes the scenes of the next covers, never to the image engine. Kleoth sends them nowhere else (not to AI apps, search, notes, webhooks or your agent); the file sits in the meeting's folder, so a command of your own run After a meeting can read it, like everything else there. New Cover on a cover you disliked reads your comment and picks another look and another idea. Ratings are kept in the meeting's folder (`cover-feedback.json`) and survive New Cover and Remove Cover. Covers from earlier versions are not asked about.

Not yet checked: the rating row in the running app by hand (a click on a star, the focus ring, VoiceOver), and OpenRouter and a local image server with the new prompts.

**SHA-256** (`Kleoth-0.9.0.dmg`): `ce3f7f64d2d734e8bcfd1329a73770ab7cd775ddfeb80a487a0efe9958395171`

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
