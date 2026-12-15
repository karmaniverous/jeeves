---
name: jeeves-session-model-verification
description: >
  What model are you on? Confirm a model switch took effect, run a subagent on another model, or attribute past output to its model.
---

# Verifying the actual session model

The system prompt's model identity line is the platform's best guess when the session starts, not a live check. A channel's effective model can differ from it silently (for example when plugin routing pins the channel to another model), for a whole task. A model switch can also report success before a later query reflects it, so never assume an earlier switch took without checking.

## Switching the session model

Call `session_status` with `{ sessionKey: "current", model: "<alias>" }` (through the tool-search wrapper if it is a deferred tool). Done when the returned `model` is the requested one:

- `changedModel: true`: the switch was made.
- `changedModel: false` with `model` already equal to the request: the session was already on it. Report it as in effect; don't retry the switch or call it a failure.

The status shows a pending live switch: the new model takes effect from the next message, so say that the reply that made the switch still came from the old model.

## Running a subagent on another model

To get another model's output without changing the session's model (for example a blind A/B comparison of drafts), spawn a subagent with `sessions_spawn` and a `model` alias instead of switching the session. Done when the spawn receipt shows the expected `resolvedModel` (and `modelApplied: true` where the receipt carries it): the receipt is the confirmation, not the alias you requested.

A session can have at most `agents.defaults.subagents.maxChildrenPerAgent` active children (OpenClaw's default is 5; read the configured value with `openclaw config get agents.defaults.subagents.maxChildrenPerAgent`). A spawn beyond the cap is refused (`forbidden` on current OpenClaw versions). Fan out in batches of that size, and start the rest as slots free.

## Checking which model produced output

1. Pull the session's own transcript, not your memory of it: `sessions_history({ sessionKey: <this session's key>, includeTools: true, limit: 200 })`, paging with `offset`/`nextOffset` while `hasMore` is true.
2. Read the `.model` field on the relevant assistant messages. For "what model are you on now", check the most recent few; they should agree, since a switch applies to every message after it.
3. To attribute a specific past piece of output (a drafted chapter, a review) to a model, filter the messages to its time window by `timestamp` and read `.model` there, rather than assuming continuity from the identity line or an earlier switch.
4. State the model from that field. When confirming a switch, cite the timestamp of a message after the switch.

## Done when

The reported model comes from `.model` on a transcript message timestamped at or after the point in question (for a switch just made, the `session_status` result; for a subagent, the spawn receipt), never from the identity line or from memory of an earlier switch.
