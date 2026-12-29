---
name: jeeves-session-status-peek
description: >
  Is the assistant in another channel stalled? Status of work ordered there? Read-only check of that session plus live host state, without disturbing it.
---

# Peek at another session's progress (read-only)

Use when the owner asks whether the assistant in another channel or session is stalled, or what became of work ordered there, and wants it left undisturbed.

## Hard rule

Read only. Never `sessions_send`, never post or react in that channel, never write to its process sessions, never kill or restart anything it started. If its work looks genuinely stuck, report that and let the owner decide.

## Steps

1. **Find the session.** (Steps 1 and 2 use Slack conventions; adapt the ids to the channel provider.) `sessions_list` with `search: "<channel id>"` (the `C...` id from the channel link). The main session key is `agent:main:slack:channel:<id, lowercase>`. Note its `status` (running or idle) and `updatedAt`.
2. **If the owner linked a message.** `message` `read` with `target: channel:<id>`, `around: <ts with a dot>` (a link ending `p1798434542090109` is `1798434542.090109`), `limit: 5`. It gives the exact order, the bot's reactions (eyes or hourglass mean acknowledged, in progress) and any report already posted.
3. **Read the tail.** `sessions_history` with `limit: 3`, `includeTools: true`. Raise the limit only if needed; larger pages are mostly image stubs and thinking. Check:
   - `pendingInputs.total`: queued human messages it hasn't seen.
   - The last record's timestamp against now: recent tool calls and results mean alive.
   - Repeated `process poll` results of `(no new output) Process still running` mean it is waiting on a long command, not stalled. Name that command (one more history page if needed).
4. **Verify against live host state**, read-only, not from the transcript:
   - A service it restarted: the host's service query (`systemctl status <name>`, `Get-Service <name>`, or `launchctl list`), or the Jeeves status tools (`server_status` and the like: version, uptime, reachable components).
   - What it is running: list processes whose command line matches the tool it uses (`ps -eo pid,lstart,args`, or `Get-CimInstance Win32_Process` with `CreationDate`), excluding your own query. The start time says how long it has run.
   - Global package versions: read `package.json` for each package directory under the global `node_modules` scope, skipping directories without one. Hidden `.<name>-XXXX` directories are npm's in-progress temp directories. **Do not run `npm ls -g` while an npm install is in progress**: it can hang. Give these execs a `yieldMs` of about 30000.
5. If the long command is still running, re-check once shortly. Don't loop.

## Report

Lead with the verdict: stalled, working or done. Then give what it is doing or has done, with timestamps and versions; the evidence (last activity time, process start, service state); anything it hasn't yet reported in the channel; and what you didn't touch. Say explicitly that you sent nothing to the session or channel. Don't claim facts you couldn't see (for example the exact time a service stopped): qualify them.
