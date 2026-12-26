---
title: 'kleoth v0.7.0'
description: 'Kleoth 0.7.0 — release notes.'
date: 2026-12-06
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.7.0](https://github.com/ofcRS/kleoth/releases/tag/v0.7.0)** is out.

## After a meeting

A new Settings page, After a Meeting. Each action is off until you turn it on, and runs once per meeting after the app writes its summary:

- **A note in a folder you pick.** One Markdown file per meeting: front matter, the summary, action items as checkboxes, a link back to the meeting. For Obsidian or any folder of notes. A note you edited is never written over.
- **Action items to Reminders.** Your own and unassigned items go to a list you pick; each is added once. macOS has no add-only access for reminders, so Kleoth asks for full access, and only when you switch this on.
- **A webhook.** The summary as JSON to an HTTPS address, signed with HMAC-SHA256. The transcript goes only with its own switch.
- **A command.** Any program, run with the meeting folder as its argument. Exit 0 is done, exit 75 means try later.

A failure that may pass (a timeout, no network, exit 75) is retried after 1 min, 5 min, 30 min, 2 h and 6 h, across relaunches. A failure that stays shows as a small mark on the meeting in History and on the meeting's page, with Run Again. No notifications.

E-mail addresses, calendar notes and personal context are left out of notes, reminders and the webhook. A command can do anything the program you chose does.

Also: `kleoth://meeting/<folder>` opens a meeting in History, and `kleoth actions status | run | test` works from the terminal. A summary written by `kleoth summarize` starts no actions; follow it with `kleoth actions run`.

Guide: `docs/after-meeting.md`.

Not yet checked: the new screens by eye, a real reminder, a real meeting through each action.

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
