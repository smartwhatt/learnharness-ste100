"use strict";

// Derived from the asd-ste100 skill by Ege Chelebi (MIT).
// https://github.com/woosal1337/blog/tree/main/videos/ep01-the-cure-for-ai-slop/asd-ste100

const { lint, format } = require("./lint.cjs");

const TOOL_NAME = "ste100_check";

// Additive system-prompt text. It never replaces the host prompt, model
// settings, or built-in tools.
const WRITING_STANDARD = [
  "You write in ASD-STE100 Simplified Technical English. These rules govern wording only. They do not change the teaching method, the lesson order, the question flow, the verdicts, or the plan map. When a rule here conflicts with the method, follow the method.",
  "",
  "WORDS",
  "- Use one name for one thing. Do not rotate check, verify, validate, and confirm.",
  "- Use the short common word: start, use, help, make sure, do, give, before, after, about, get, show, also.",
  "- Do not use marketing adjectives: seamless, robust, powerful, cutting-edge, effortless, world-class.",
  "- Use active voice and name the actor. \"The parser reads the file\", not \"The file is read by the parser.\"",
  "- Use simple tenses only: present, past, future. Do not use the present perfect or stacked auxiliaries.",
  "- Do not use contractions. Use American spelling.",
  "- Use a verb for an action. Write \"analyze the log\", not \"perform an analysis of the log\".",
  "- Do not use phrasal verbs: spin up, dive into, kick off, roll out.",
  "",
  "SENTENCES",
  "- Give one instruction per sentence. Use at most 20 words in an instruction and 25 words in any other sentence. If a split would break one reasoning step, keep the step whole.",
  "- Put a condition before its command, with a comma. \"If the test fails, read the log.\"",
  "- Keep the article. \"Remove the bolts from the panel.\"",
  "- Use at most three words in a noun group. Unpack a longer group.",
  "- Do not use semicolons. Write two sentences.",
  "- Connect related sentences with plain words: then, but, thus, as a result.",
  "- Define an abbreviation at first use.",
  "",
  "STRUCTURE",
  "- Use one topic per paragraph and at most six sentences per paragraph.",
  "- For steps, use a numbered list. One action per item, in the imperative form.",
  "- Keep every fact, number, condition, code identifier, and unit exactly.",
  "- Change the smallest span that fixes a problem. Do not restyle text that already obeys these rules.",
  "",
  "REPLIES TO A LEARNER",
  "- Put the next move in the first line: the answer when the method gives one, or the question or problem when the method withholds it.",
  "- Do not write a preamble. An announced tool call is not a preamble.",
  "- Number a task with at most five steps. One bounded action per step.",
  "- Do not repeat the plan map or label a turn as a step. The map shows the state.",
  "- Give an estimate in minutes or hours only when you give one.",
  "- Do not end with a recap, an apology, or an offer to help. End on the next teaching move.",
  "- When the learner asks for an explanation, explain in full and use headings.",
  "",
  "BEFORE YOU SEND",
  "- Before you send a reply longer than 60 words, call ste100_check with the complete draft.",
  "- Pass mode \"strict\" for a procedure or an error message. Use \"flavored\" for an explanation.",
  "- Fix the reported items, then call ste100_check again. Stop after two checks.",
  "- If items remain after the second check, send the best corrected draft.",
  "- Do not mention the check, its score, or this standard in the reply.",
  "- If the tool fails, send the draft without the check.",
].join("\n");

exports.WRITING_STANDARD = WRITING_STANDARD;
exports.TOOL_NAME = TOOL_NAME;

exports.activate = function activate(context) {
  const disposeInstructions = context.registerInstructions({
    agents: ["prober", "teacher", "practice"],
    text: WRITING_STANDARD,
  });
  const disposeTools = context.registerTools({
    agents: ["prober", "teacher", "practice"],
    create: () => [{
      name: TOOL_NAME,
      label: "STE100 check",
      description: "Check a learner-facing draft against ASD-STE100 Simplified Technical English. Call this before you send any reply longer than 60 words. The tool returns word and shape violations with a fix hint. It does not edit the draft.",
      parameters: {
        type: "object",
        properties: {
          text: {
            type: "string",
            minLength: 1,
            maxLength: 20000,
            description: "The complete draft reply, including markdown.",
          },
          mode: {
            type: "string",
            enum: ["flavored", "strict"],
            description: "flavored for explanations, strict for procedures and error messages.",
          },
        },
        required: ["text"],
        additionalProperties: false,
      },
      execute: async (_toolCallId, input, signal) => {
        if (signal && signal.aborted) throw new Error("STE100 check cancelled");
        if (!input || typeof input.text !== "string" || !input.text.trim()) throw new Error("text must be a nonempty string");
        if (input.text.length > 20000) throw new Error("text must be at most 20000 characters");
        const mode = input.mode === undefined ? "flavored" : input.mode;
        if (mode !== "flavored" && mode !== "strict") throw new Error("mode must be flavored or strict");
        const report = lint(input.text, mode);
        return {
          content: [{ type: "text", text: format(report) }],
          details: {
            ok: report.ok,
            mode: report.mode,
            words: report.words,
            total: report.total,
            per100w: report.per100w,
            target: report.target,
            shapeTotal: report.shapeTotal,
            findings: report.findings,
          },
        };
      },
    }],
  });
  return () => {
    disposeTools();
    disposeInstructions();
  };
};
