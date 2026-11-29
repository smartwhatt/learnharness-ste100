# STE100 writing

A LearnHarness plugin for ASD-STE100 Simplified Technical English. It makes the `prober`, `teacher` and `practice` agents write in that standard and gives them a checker for their own draft.

The plugin has two parts:

- One system-prompt block with the writing rules.
- One tool, `ste100_check`. The rules tell the agent to call it before it sends a reply longer than 60 words.

The tool runs a JavaScript port of the skill linter. It returns each violation with the offending phrase and a fix hint. The agent fixes the items and calls the tool again. The rules cap the loop at two checks.

## Install

Download [the latest release](https://github.com/smartwhatt/learnharness-ste100/releases/latest). Use the `ste100-writing-1.1.2.zip` asset, not the "Source code" archives.

1. Unzip the archive into `<learning data>/plugins/`. It creates `ste100-writing/dist/`.
2. Restart LearnHarness.
3. Open Settings → Community plugins, then enable **STE100 writing**.

On macOS the plugins directory is:

```text
~/Library/Application Support/LearnHarness/data/plugins
```

The archive produces this layout:

```text
plugins/ste100-writing/
  dist/
    manifest.json
    backend.cjs
    lint.cjs
```

Do not add a nested `dist/ste100-writing/` layer. Keep any sibling `data/` directory when you update the plugin.

## What it changes

| Agent | Effect |
| --- | --- |
| `prober` | Probe questions use plain words and one question per sentence. |
| `teacher` | Explanations use the reply shape: answer first, then detail. |
| `practice` | Practice prompts use short instructions and explicit conditions. |
| All three | `ste100_check` is available. The agent should call it before it sends a reply longer than 60 words. |

## How it composes

The host adds the block to the end of its own system prompt for the three agents. It does not replace the built-in teaching method, voice, formatting guide, or tool rules. The host rebuilds the prompt each turn.

The block opens with a precedence rule: on a conflict, the teaching method wins. The reply rules then keep the common conflicts out:

- The first line holds the next move. For a Socratic step, that move is the question.
- An announced tool call is not a preamble.
- The rules do not ask the agent to repeat the plan map or label a turn as a step.
- A sentence that carries one reasoning step may run past the cap.

## Verify

1. Open a teaching session.
2. Ask for a procedure with at least three steps.
3. Check that the reply puts the action in the first line, numbers the steps, and has no closer.

The tool card shows the score and the findings. A clean draft reports `Clean. Send the draft.`

## Limits

- The plugin works at the prompt level. The agent can skip the tool call. LearnHarness has no public hook for model output, so the plugin cannot force a check or rewrite the reply.
- The tool reports violations. It does not edit the draft.
- The pass rule is strict: zero violations and zero shape issues. The tool reports the per-100-word rate for context.
- The rules are a condensed adaptation. See [Credit](#credit) and [NOTICE](NOTICE).
- Tested against LearnHarness 0.7.0, plugin API 1.

## Credit

The writing rules and the linter come from Ege Chelebi's `asd-ste100` skill. He built it for [The cure for AI slop](https://www.chele.bi/videos/the-cure-for-ai-slop).

- Source: [woosal1337/blog: videos/ep01-the-cure-for-ai-slop/asd-ste100](https://github.com/woosal1337/blog/tree/main/videos/ep01-the-cure-for-ai-slop/asd-ste100)
- Author: [Ege Chelebi](https://www.chele.bi)
- License: MIT, Copyright (c) 2026 Ege Chelebi

This plugin adapts the skill to the LearnHarness plugin API. The rules and the linter scoring come from the skill. The tool interface and the LearnHarness integration are this project's work.

## Files

- `dist/backend.cjs` holds `WRITING_STANDARD` and the tool definition.
- `dist/lint.cjs` holds the linter port (score v2, shape v1).
- `scripts/package.sh` builds the release archive in `dist-artifacts/`.

Edit a file, restart LearnHarness, and the next turn uses the new text.

## License

MIT. See [LICENSE](LICENSE).
