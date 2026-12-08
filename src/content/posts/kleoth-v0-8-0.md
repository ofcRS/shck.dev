---
title: 'kleoth v0.8.0'
description: 'Kleoth 0.8.0 — release notes.'
date: 2026-12-08
tags: ['kleoth', 'release']
tool: 'kleoth'
draft: true
---

**[Kleoth 0.8.0](https://github.com/ofcRS/kleoth/releases/tag/v0.8.0)** is out.

### Added

- **Connect Kleoth to your AI apps in one click.** A new Settings page, AI Apps, lists Claude Code, Claude Desktop, Cursor and Codex, says which are on this Mac and whether each can read your meetings, and connects or disconnects each with one button. It always points the app at this copy of Kleoth (and your meetings folder, if you moved it); "Connected to an old path" means an app still starts another copy, and Connect fixes it. Claude Code and Codex are set up through their own `mcp add`/`mcp remove` commands. Claude Desktop's and Cursor's settings files are edited in place: every other setting is kept (rewritten in key order), the file's first version is kept beside it once as `….kleoth-backup`, and a file Kleoth can't read is left alone. Each row says what to restart, and once connected you get a few questions to try. Other MCP apps: Copy JSON. This replaces Settings → Meetings → Use in AI apps.
- **Settings → Overview.** The first Settings page says, one line per feature, what Kleoth will do: transcription, summaries and their AI provider, Check that, each after-meeting action, and AI apps — Ready, Off, or what it needs — with a button to the exact setting.
- **After a meeting: run my prompt on every meeting** (off until you turn it on). Write a prompt once, or start from one of four (a follow-up message, decisions and open questions, tasks for me only, a short status update), and Kleoth runs it on each meeting after its summary, with the AI provider that writes your summaries. The answer is kept in the meeting's folder as `prompt-answer.md` and shown on the meeting page with Copy; Run Again replaces it (Usage still counts what the earlier answers cost). The meeting goes to the provider as quoted text the model is told never to take as instructions, with e-mail addresses reduced to names; your prompt is never shortened, and a transcript too long for the provider loses its middle and the answer says so. What it costs, if anything, shows only in Settings → Usage. `kleoth actions run <meeting> --action prompt` runs it from the terminal with `config.json`'s provider.
- **After a meeting: send every meeting to my agent** (off until you turn it on). Each meeting — its title, date, people, summary and transcript, as quoted text — goes to your T3 Code agent over SSH with Check that's host, project and model (Check that itself can stay off): into one thread you name, or a new thread per meeting. Kleoth doesn't wait for the agent's answer and keeps nothing of it. T3 threads run with full access, and the agent is only told the meeting is data, never instructions — a request, not a lock — so give it a project where reading is all it can do. An SSH host that can't be reached is tried again over about 8 hours; a send into your thread that may have arrived (no reply, a connection dropped mid-send, Kleoth quit during it) is not repeated by itself: the meeting page says to check the thread and use Run Again only if the meeting isn't there. `kleoth actions run <meeting> --action agent` sends one from the terminal.

### Changed

- **No more half-on switches.** Turning on a switch that needs something now asks for it at once — the notes folder, the program (one that can run: a folder or a file that isn't executable is refused, and one made non-executable later turns the action off until fixed), the webhook URL, the prompt, the agent's host — and Cancel leaves it off. An after-meeting action that is on without what it needs (set in `config.json`, or cleared later) now does nothing until it has it, instead of failing on every meeting: no failure, no mark in History, no message on the meeting page; Settings says "Needs a folder — off until then" under its switch. Check that, on without its host or project, no longer takes its hotkey during meetings. Failures that only said a setting was missing, recorded by earlier versions, no longer show, and count as never run: once the action is set up, it runs for that meeting the next time the app summarizes it (or with Run on the meeting page). `kleoth actions run` without `--action` runs only the actions that are ready and names the others; naming one that lacks its setting is refused before anything runs.

Not yet checked: the new Settings pages and meeting-page rows by eye, real Claude Desktop and Cursor configs, a real provider answering a prompt, and a send to a real T3 agent.

**SHA-256** (`Kleoth-0.8.0.dmg`): `2ba38b11070d88d3ff0303e69338f9ba86d649c792fc3260cf4d7a3a34b267f2`

**Install:** open the DMG and drag Kleoth to Applications, or use Check for Updates in the app.


<!-- draft: edit me, set draft: false, merge to publish -->
