// Self-check for plain(): `npm run check:md`. No test framework on purpose — one file,
// plain asserts, runs on node's type stripping.
import assert from "node:assert/strict";
import { plain } from "./md.ts";

assert.equal(plain("**Day 1** — shooting"), "Day 1 — shooting");
assert.equal(plain("### Week Plan"), "WEEK PLAN");
assert.equal(plain("- plant foot\n- follow through"), "• plant foot\n• follow through");
assert.equal(plain("* one\n* two"), "• one\n• two");
assert.equal(plain("keep your *knee* bent"), "keep your knee bent");
assert.equal(plain("use `inside foot`"), "use inside foot");
assert.equal(plain("see [the drill](https://x.dev)"), "see the drill (https://x.dev)");
assert.equal(plain("> plant firmly"), "plant firmly");
assert.equal(plain("a\n\n\n\nb"), "a\n\nb");
assert.equal(plain("1. jog\n2. shoot"), "1. jog\n2. shoot");      // numbered lists untouched
assert.equal(plain("5 * 3 sets"), "5 * 3 sets");                   // lone asterisk isn't emphasis
assert.equal(plain("snake_case_name stays"), "snake_case_name stays");
assert.equal(plain("```\nshoot\n```"), "shoot");

console.log("md.ts ok");
