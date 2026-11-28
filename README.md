# STE100 writing

A LearnHarness plugin that adds the ASD-STE100 Simplified Technical English standard to the system prompt of the `prober`, `teacher` and `practice` agents.

The agent then writes shorter sentences, uses active voice and plain words, and starts a reply with the next action. The plugin does not block, lint, or rewrite model output. It adds one instruction block. The host keeps its own prompt, model settings and tools.

## Install

1. Copy the contents of `dist/` into `<learning data>/plugins/ste100-writing/dist/`.
2. Open LearnHarness, then open Settings → Community plugins.
3. Click Refresh.
4. Enable **STE100 writing**.

On macOS the plugins directory is:

```text
~/Library/Application Support/LearnHarness/data/plugins
```

The installed layout must be:

```text
plugins/ste100-writing/
  dist/
    manifest.json
    backend.cjs
```

Do not add a nested `dist/ste100-writing/` layer. Keep any sibling `data/` directory when you update the plugin.

## Verify

1. Open a teaching session.
2. Ask a question that needs a procedure, for example "How do I export a chat?".
3. Check that the reply puts the action in the first line and numbers the steps.

## What it changes

| Agent | Effect |
| --- | --- |
| `prober` | Probe questions use plain words and one question per sentence. |
| `teacher` | Explanations use the reply shape: answer first, then detail. |
| `practice` | Practice prompts use short instructions and explicit conditions. |

The prompt text is in `dist/backend.cjs` as `WRITING_STANDARD`. Edit it there, restart LearnHarness, and the next turn uses the new text.

## Limits

- The plugin changes prompt text only. It cannot guarantee that every sentence obeys the standard.
- The rules are a condensed, unofficial summary. See [NOTICE](NOTICE).
- Tested against LearnHarness 0.7.0, plugin API 1.

## License

MIT. See [LICENSE](LICENSE).
