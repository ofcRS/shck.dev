---
title: 'kleoth v0.6.0'
description: 'Kleoth 0.6.0 — release notes.'
date: 2026-12-06
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.6.0](https://github.com/ofcRS/kleoth/releases/tag/v0.6.0)** is out.

## Kleoth starts to know you, and your AI apps can read your meetings

Everything here is off until you turn it on, and an update turns nothing on.

**Calendar, read deeper.** A recording now finds the event you joined late, and keeps its attendees, organizer, notes and its recurring series in `meta.json` on your Mac. With calendar access, the menu shows "Up next": today's next calls, each with a Record button. Nothing starts by itself. The menu suggests calendar access once; onboarding and Settings → Meetings → Calendar have it too.

**Personal context in summaries (opt-in).** Settings → Meetings → Personal context. With it on, a summary request also carries:

- your profile, which you write in `~/Kleoth/context/me.md`;
- what Kleoth knows about the people in the meeting, from one plain file per person that it writes without AI and that you can add notes to;
- the event's notes;
- the TL;DR and action items of up to three earlier meetings that everyone in this meeting was in.

At most 6,000 characters, quoted as data, with e-mail addresses, call-link passwords and passcode lines removed. It goes to your summary provider, which may be a cloud service; the switch says which. Preview shows what would be sent, and each meeting's `context.json` records what was. An earlier meeting is never quoted to a meeting with someone who was not in it.

**Your meetings in AI apps.** `kleoth mcp` lets Claude Code, Claude Desktop, Cursor and other MCP apps search and read your meetings: find by any words, list by date or person, read summaries, transcripts and action items. It only reads, and runs on your Mac; the AI app sends what it reads to its own model. Personal context, calendar notes and attendee addresses are not exposed. The tool ships inside the app, and Settings → Meetings → Use in AI apps copies the setup.

**Search inside meetings.** History's search field now finds what was said and summarized, with words matching in any form, in Russian and English. From the terminal: `kleoth list`, `kleoth show`, `kleoth search`.

**Also changed.** An attendee with no display name is no longer sent to the summary provider as a bare e-mail address. `output_dir` in `~/.config/kleoth/config.json` is now honoured for reading and writing.

Not yet checked: a real calendar, a real summary with personal context, a real AI app connecting, and the bundled tool after a first install from the DMG (macOS may block a not-notarized helper; the app clears the quarantine flag on it at launch).

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
