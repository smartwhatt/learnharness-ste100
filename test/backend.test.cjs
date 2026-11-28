"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const plugin = require("../dist/backend.cjs");

function fakeContext() {
  const calls = [];
  const disposed = [];
  return {
    calls,
    registerInstructions(contribution) {
      calls.push(contribution);
      return () => disposed.push(contribution);
    },
    disposed,
  };
}

test("registers additive instructions for all three native agents", () => {
  const context = fakeContext();
  plugin.activate(context);
  assert.equal(context.calls.length, 1);
  assert.deepEqual(context.calls[0].agents, ["prober", "teacher", "practice"]);
  assert.equal(context.calls[0].text, plugin.WRITING_STANDARD);
  assert.ok(context.calls[0].text.trim().length > 0);
});

test("activation returns the registration disposer", () => {
  const context = fakeContext();
  const cleanup = plugin.activate(context);
  assert.equal(typeof cleanup, "function");
  cleanup();
  assert.deepEqual(context.disposed, [context.calls[0]]);
});

test("the standard stays within the system-prompt budget", () => {
  const words = plugin.WRITING_STANDARD.split(/\s+/).filter(Boolean);
  assert.ok(words.length < 500, `Expected fewer than 500 words, got ${words.length}`);
  assert.ok(!plugin.WRITING_STANDARD.includes(";"), "The standard must not use semicolons");
});
