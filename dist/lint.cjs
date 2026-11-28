"use strict";

// Derived from the asd-ste100 skill by Ege Chelebi (MIT).
// https://github.com/woosal1337/blog/tree/main/videos/ep01-the-cure-for-ai-slop/asd-ste100

// Port of the ASD-STE100 skill linter (score v2, shape v1) to plain CommonJS.
// No dependencies. The plugin runs this on a model draft before the draft is
// shown, so the model can fix the reported items.
const SCORE_VERSION = 2;
const SHAPE_VERSION = 1;
const TARGETS = { flavored: 2.5, strict: 1.5 };

const MARKETING = ["seamless", "seamlessly", "robust", "powerful", "cutting-edge", "effortless", "effortlessly",
  "world-class", "next-generation", "revolutionary", "blazing", "lightning-fast", "elegant", "delightful",
  "turnkey", "best-in-class", "state-of-the-art", "game-changing", "first-class", "battle-tested",
  "enterprise-grade", "supercharge", "unlock", "unleash", "empower", "empowers"];
const BANNED = ["begin", "begins", "commence", "commences", "initiate", "initiates", "originate",
  "utilize", "utilizes", "utilizing", "leverage", "leverages", "leveraging", "facilitate", "facilitates",
  "ensure", "ensures", "ensuring", "prior to", "subsequent to", "obtain", "obtains", "acquire", "acquires",
  "demonstrate", "demonstrates", "additionally", "furthermore", "moreover", "comprehensive", "comprehensively",
  "utilization", "aforementioned", "henceforth", "therein", "whilst", "amongst", "numerous", "myriad", "plethora",
  "provide", "provides", "provided", "in order to", "a variety of", "in the event that", "due to the fact that",
  "it is important to note"];
const STRICT_BANNED = ["however", "since", "should", "shall", "using", "follow", "follows", "followed"];
const PHRASAL = ["spin up", "spin down", "reach out", "dive into", "dives into", "diving into", "kick off", "kicks off",
  "roll out", "rolls out", "tear down", "ramp up", "circle back", "drill down", "spun up", "reaching out"];
const MODAL_HEDGE = ["it is important to note", "it should be noted", "it is worth noting", "please note that",
  "as mentioned", "as noted above"];
const BE = "(?:am|is|are|was|were|be|been|being)";
const PP_IRREG = "(?:done|made|sent|read|built|kept|held|set|put|run|written|shown|given|taken|found|got|gotten|seen|known|thrown|drawn)";
const STATIVE = "(?:closed|opened?|damaged|completed?|installed|connected|required|expected|configured|enabled|disabled|deprecated|supported)";
const FUNC_WORDS = new Set(("a an the this that these those of for to in on at by with from as and or but if " +
  "when then than not no is are was were be been being am do does did has have had will would can could " +
  "may might must should shall it its their your our his her they we you i").split(/\s+/));

const OPENERS = ["great question", "good question", "let me", "i'll", "i will", "sure", "certainly",
  "absolutely", "looking at your", "to answer your question", "happy to help",
  "i'd be happy to", "that's a great", "first,", "alright", "okay so", "let's"];
const CLOSERS = ["let me know if", "hope this helps", "hope that helps", "happy to clarify",
  "feel free to ask", "feel free to reach", "anything else", "if you have any questions",
  "if you have any other questions", "i'm here to help", "do not hesitate", "don't hesitate"];
const RECAP = ["to summarize", "in summary", "to recap", "as a recap", "in conclusion", "to sum up",
  "i have now", "i've now", "overall,"];
const HEDGE = ["perhaps", "arguably", "presumably", "conceivably", "ostensibly", "somewhat",
  "kind of", "sort of", "more or less", "it seems that", "it appears that", "fairly straightforward"];
const VAGUE = ["some work", "a bit of work", "a while", "shortly", "fairly soon", "a few moments",
  "not too long", "some time", "in no time", "quite quick", "pretty quick"];
const SOFTENER = ["uh oh", "oh no", "there seems to be a problem", "there seems to be an issue",
  "unfortunately", "i apologize", "apologies", "my apologies", "sorry about that"];

const HINTS = {
  "long_sentence(>20w)": "Split it into sentences of 20 words or fewer for an instruction and 25 or fewer for description.",
  semicolon: "Write two sentences.",
  contraction: "Expand the contraction.",
  passive_voice: "Name the actor and use active voice.",
  complex_tense: "Use simple present, past, or future.",
  ing_main_verb: "Use a simple tense verb.",
  nominalization: "Use a verb for the action.",
  phrasal_verb: "Use a plain verb.",
  banned_word: "Use the short common word.",
  marketing_adjective: "Delete the marketing adjective.",
  modal_hedge: "Delete the hedge.",
  "long_paragraph(>6s)": "Split the paragraph.",
  strict_banned_word: "Use the strict word: but, because, can, must, obey, or use.",
  preamble_opener: "Start with the answer or the next action.",
  closer: "Delete the closer.",
  recap_marker: "Delete the recap.",
  hedge: "Delete the hedge.",
  vague_estimate: "Give an estimate in minutes or hours.",
  error_softener: "Give the cause and the fix.",
  "action_list(>5)": "Split the list into do now and later.",
};

const norm = (text) => text.replace(/’/g, "'");

function stripCode(text) {
  let t = text.replace(/```[\s\S]*?```/g, " ");
  t = t.replace(/`[^`]*`/g, " ");
  return t;
}

function paragraphs(raw) {
  let t = raw.replace(/```[\s\S]*?```/g, "\n\n");
  t = t.replace(/^[ \t]*```.*$/gm, "\n");
  t = t.replace(/`[^`]*`/g, " ");
  return t.split(/\n\s*\n/).filter((p) => p.trim());
}

function sentences(text) {
  const out = [];
  for (const line of text.split("\n")) {
    let s = line.trim();
    if (!s) continue;
    s = s.replace(/^\s*#{1,6}\s*/, "");
    s = s.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "");
    if (!s) continue;
    for (const part of s.split(/(?<=[.!?:])\s+(?=[A-Z0-9"'-])/)) {
      const p = part.trim();
      if (p) out.push(p);
    }
  }
  return out;
}

function wc(s) {
  const m = s.match(/[A-Za-z0-9][A-Za-z0-9'\-/]*/g);
  return m ? m.length : 0;
}

function phrasesHit(text, phrases) {
  const low = norm(text).toLowerCase();
  const hits = [];
  for (const phrase of phrases) {
    const re = new RegExp("(?<![a-z])" + phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z])", "g");
    let m;
    while ((m = re.exec(low))) hits.push(phrase);
  }
  return hits;
}

function nounTrains(text) {
  const hits = [];
  for (const sentence of sentences(text)) {
    const words = sentence.match(/[A-Za-z][A-Za-z'-]*/g) || [];
    words.shift();
    let run = [];
    for (const word of words.concat([""])) {
      if (word && !FUNC_WORDS.has(word.toLowerCase()) && !/^[A-Z]/.test(word)) {
        run.push(word);
      } else {
        if (run.length >= 4) hits.push(run.join(" "));
        run = [];
      }
    }
  }
  return hits;
}

function longLists(raw) {
  let count = 0;
  let run = 0;
  for (const line of raw.split("\n")) {
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) run++;
    else if (!line.trim()) continue;
    else {
      if (run > 5) count++;
      run = 0;
    }
  }
  if (run > 5) count++;
  return count;
}

function proseParagraphs(raw) {
  // Lists and tables are not prose paragraphs. The five-item action cap and
  // the reference-table carve-out are Layer 2 rules of their own.
  const prose = raw.split("\n").filter((line) =>
    !/^\s*(?:[-*+]|\d+[.)])\s+/.test(line) && !/^\s*\|/.test(line) && !/^\s*-{3,}/.test(line),
  ).join("\n");
  return paragraphs(prose);
}

function shape(raw) {
  const text = norm(stripCode(raw));
  const sents = sentences(text);
  const s = {};
  s.preamble_opener = sents.length ? phrasesHit(sents[0], OPENERS).length : 0;
  s.closer = phrasesHit(text, CLOSERS).length;
  s.recap_marker = phrasesHit(text, RECAP).length;
  s.hedge = phrasesHit(text, HEDGE).length;
  s.vague_estimate = phrasesHit(text, VAGUE).length;
  s.error_softener = phrasesHit(text, SOFTENER).length;
  s["action_list(>5)"] = longLists(raw.replace(/```[\s\S]*?```/g, "\n"));
  return s;
}

function excerptAt(text, index, length) {
  const start = Math.max(0, index - 45);
  const end = Math.min(text.length, index + length + 45);
  return (start > 0 ? "..." : "") + text.slice(start, end).replace(/\s+/g, " ").trim() + (end < text.length ? "..." : "");
}

function collect(text, rule, regex, limit) {
  const out = [];
  const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : regex.flags + "g");
  let m;
  while ((m = re.exec(text)) && out.length < limit) {
    out.push({ rule, match: m[0], excerpt: excerptAt(text, m.index, m[0].length), hint: HINTS[rule] });
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

function longSentenceFinding(sentence) {
  return {
    rule: "long_sentence(>20w)",
    match: `${sentence.trim().split(/\s+/).length} words`,
    excerpt: sentence.length > 130 ? sentence.slice(0, 130).trim() + "..." : sentence,
    hint: HINTS["long_sentence(>20w)"],
  };
}

function lint(raw, mode = "flavored") {
  const strict = mode === "strict";
  const text = norm(stripCode(raw));
  const sents = sentences(text);
  const words = sents.reduce((n, s) => n + wc(s), 0) || 1;
  const findings = [];
  const violations = {};

  const longs = sents.map((s) => [wc(s), s]).filter(([n]) => n > 20);
  violations["long_sentence(>20w)"] = longs.length;
  for (const [, s] of longs.slice(0, 3)) findings.push(longSentenceFinding(s));

  const semicolons = [];
  for (let i = 0; i < text.length && semicolons.length < 3; i++) {
    if (text[i] === ";") semicolons.push(i);
  }
  violations.semicolon = semicolons.length ? (text.match(/;/g) || []).length : 0;
  for (const i of semicolons) findings.push({ rule: "semicolon", match: ";", excerpt: excerptAt(text, i, 1), hint: HINTS.semicolon });

  // Explicit forms only. A possessive such as "the host's loader" is not a
  // contraction, and a blanket 's match would flag it.
  const contraction = /\b(?:i'm|you're|we're|they're|it's|that's|there's|what's|he's|she's|who's|i've|we've|they've|you've|could've|would've|should've|i'll|you'll|he'll|she'll|we'll|they'll|it'll|i'd|you'd|he'd|she'd|we'd|they'd|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|won't|wouldn't|can't|couldn't|shouldn't|mustn't|let's)\b/gi;
  violations.contraction = (text.match(contraction) || []).length;
  findings.push(...collect(text, "contraction", contraction, 3));

  const passive = new RegExp("\\b" + BE + "\\s+(\\w+ed|" + PP_IRREG + ")\\b", "gi");
  let passiveCount = 0;
  const passiveFindings = [];
  let pm;
  while ((pm = passive.exec(text)) && passiveFindings.length < 3) {
    const participle = pm[1];
    if (new RegExp("^" + STATIVE + "$", "i").test(participle)) continue;
    passiveCount++;
    passiveFindings.push({ rule: "passive_voice", match: pm[0], excerpt: excerptAt(text, pm.index, pm[0].length), hint: HINTS.passive_voice });
  }
  const stativeBy = new RegExp("\\b" + BE + "\\s+" + STATIVE + "\\s+by\\b", "gi");
  while ((pm = stativeBy.exec(text))) {
    passiveCount++;
    if (passiveFindings.length < 3) passiveFindings.push({ rule: "passive_voice", match: pm[0], excerpt: excerptAt(text, pm.index, pm[0].length), hint: HINTS.passive_voice });
  }
  violations.passive_voice = passiveCount;
  findings.push(...passiveFindings);

  const complexTense = new RegExp("\\b(?:(?:may|might|could|would|should|must|will|shall|can)\\s+)?(?:have|has|had)\\s+(?:been\\s+)?(?:\\w+ed|" + PP_IRREG + ")\\b", "gi");
  violations.complex_tense = (text.match(complexTense) || []).length;
  findings.push(...collect(text, "complex_tense", complexTense, 2));

  const ing = new RegExp("\\b" + BE + "\\s+\\w+ing\\b", "gi");
  violations.ing_main_verb = (text.match(ing) || []).length;
  findings.push(...collect(text, "ing_main_verb", ing, 2));

  const nominal = new RegExp("\\b(?:perform(?:s|ed)?|conduct(?:s|ed)?|carry out|carries out|make use of|makes use of)\\b|\\b\\w{4,}(?:tion|ment|ance|ence)\\s+of\\b", "gi");
  violations.nominalization = (text.match(nominal) || []).length;
  findings.push(...collect(text, "nominalization", nominal, 2));

  const phrasalHits = phrasesHit(text, PHRASAL);
  violations.phrasal_verb = phrasalHits.length;
  findings.push(...collect(text, "phrasal_verb", new RegExp("\\b(?:" + PHRASAL.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), 2));

  const bannedHits = phrasesHit(text, BANNED);
  violations.banned_word = bannedHits.length;
  findings.push(...collect(text, "banned_word", new RegExp("\\b(?:" + BANNED.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), 3));

  const marketingHits = phrasesHit(text, MARKETING);
  violations.marketing_adjective = marketingHits.length;
  findings.push(...collect(text, "marketing_adjective", new RegExp("\\b(?:" + MARKETING.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), 2));

  const modalHits = phrasesHit(text, MODAL_HEDGE);
  violations.modal_hedge = modalHits.length;
  findings.push(...collect(text, "modal_hedge", new RegExp("\\b(?:" + MODAL_HEDGE.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), 2));

  const paragraphViolations = proseParagraphs(raw).filter((p) => sentences(norm(stripCode(p))).length > 6);
  violations["long_paragraph(>6s)"] = paragraphViolations.length;
  for (const p of paragraphViolations.slice(0, 2)) {
    findings.push({ rule: "long_paragraph(>6s)", match: `${sentences(norm(stripCode(p))).length} sentences`, excerpt: p.replace(/\s+/g, " ").slice(0, 110).trim() + "...", hint: HINTS["long_paragraph(>6s)"] });
  }

  const emDash = (raw.match(/[—–]/g) || []).length;
  if (strict) {
    let strictCount = phrasesHit(text, STRICT_BANNED).length;
    strictCount += (text.match(/(?<![A-Za-z])may(?![a-z])/g) || []).length;
    violations.strict_banned_word = strictCount;
    findings.push(...collect(text, "strict_banned_word", new RegExp("\\b(?:" + STRICT_BANNED.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi"), 2));
    violations.em_dash = emDash;
  }

  const shapeCounts = shape(raw);
  const shapeFindings = [];
  const walk = (rule, list, limit) => {
    const hits = phrasesHit(text, list);
    if (!hits.length) return;
    for (const hit of hits.slice(0, limit)) {
      const idx = text.toLowerCase().indexOf(hit);
      shapeFindings.push({ rule, match: hit, excerpt: idx >= 0 ? excerptAt(text, idx, hit.length) : hit, hint: HINTS[rule] });
    }
  };
  if (shapeCounts.preamble_opener) {
    const first = sents[0] || "";
    shapeFindings.push({ rule: "preamble_opener", match: first.split(/\s+/).slice(0, 4).join(" "), excerpt: first.slice(0, 110), hint: HINTS.preamble_opener });
  }
  walk("closer", CLOSERS, 2);
  walk("recap_marker", RECAP, 2);
  walk("hedge", HEDGE, 2);
  walk("vague_estimate", VAGUE, 2);
  walk("error_softener", SOFTENER, 2);
  if (shapeCounts["action_list(>5)"]) shapeFindings.push({ rule: "action_list(>5)", match: "list", excerpt: "A list has more than 5 items.", hint: HINTS["action_list(>5)"] });

  const total = Object.values(violations).reduce((n, v) => n + v, 0);
  const per100w = Math.round((total * 100) / words * 100) / 100;
  const target = TARGETS[mode];
  const shapeTotal = Object.values(shapeCounts).reduce((n, v) => n + v, 0);
  const limited = [...shapeFindings, ...findings].slice(0, 12);
  return {
    scoreVersion: SCORE_VERSION,
    shapeVersion: SHAPE_VERSION,
    mode,
    words,
    sentences: sents.length,
    violations,
    total,
    per100w,
    target,
    shape: shapeCounts,
    shapeTotal,
    emDash,
    nounTrains: nounTrains(text),
    findings: limited,
    truncated: findings.length > limited.length,
    underTarget: per100w <= target && shapeTotal === 0,
    ok: total === 0 && shapeTotal === 0,
  };
}

function format(report) {
  const lines = [];
  const head = `STE100 ${report.mode}: ${report.words} words, ${report.total} word violations, ${report.per100w} per 100 words (target under ${report.target}). Shape issues: ${report.shapeTotal}.`;
  lines.push(report.ok ? `${head} Clean. Send the draft.` : report.underTarget ? `${head} The rate is under target. Fix the listed items anyway.` : head);
  if (!report.ok) {
    if (report.findings.length) {
      lines.push("", "Fix these items, then call ste100_check again with the full draft:");
      report.findings.forEach((f, i) => {
        lines.push(`${i + 1}. [${f.rule}] ${f.match ? `"${f.match}" in ` : ""}"${f.excerpt}" -> ${f.hint}`);
      });
      if (report.truncated) lines.push("", "More items exist. Fix these first.");
    }
  }
  if (report.emDash) lines.push("", `Em dash count: ${report.emDash} (style marker, not scored).`);
  return lines.join("\n");
}

module.exports = { lint, format, TARGETS, SCORE_VERSION, SHAPE_VERSION };
