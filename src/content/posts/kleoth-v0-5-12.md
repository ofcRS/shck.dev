---
title: 'kleoth v0.5.12'
description: 'Kleoth 0.5.12 — release notes.'
date: 2026-12-03
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.5.12](https://github.com/ofcRS/kleoth/releases/tag/v0.5.12)** is out.

## Check that gives a verified answer, not a fast one

The first real use of Check that showed its instructions held the agent back: told to answer fast from "one or two lookups", it skipped the queries the questions needed and promised to check after the call.

- The agent is now asked for a true answer within about 90 seconds: it runs the read-only lookups a question needs, including queries, logs and the tracker, and answers every question asked together.
- It reads the project's other threads in T3 Code for the work so far (reading only, never writing to them).
- "I'll check after the call" is a last resort, with what was tried and what stopped it.
- The wait limit is 180 s (was 120 s), and after 30 s the card says the agent is still looking.

The read-only and quoted-data rules are unchanged. Read-only is still an instruction, not a lock.

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
