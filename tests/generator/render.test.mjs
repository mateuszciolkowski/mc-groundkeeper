import { test } from "node:test";
import assert from "node:assert/strict";
import { render, RenderError } from "../../generator/lib/render.mjs";

test("substitutes paths", () => {
  assert.equal(render("Hi {{p.name}}", { p: { name: "x" } }), "Hi x");
});
test("missing path throws naming the path", () => {
  assert.throws(() => render("{{p.nope}}", { p: {} }), (e) => e instanceof RenderError && e.message.includes("p.nope"));
});
test("if takes else on empty array and falsy values", () => {
  const t = "{{#if a}}Y{{else}}N{{/if}}";
  for (const a of [[], "", null, undefined, false]) assert.equal(render(t, { a }), "N");
  assert.equal(render(t, { a: [1] }), "Y");
  assert.equal(render("{{#if a}}Y{{/if}}", { a: 0 }), "Y");
});
test("each with this.x", () => {
  assert.equal(render("{{#each l}}{{this.n}}-{{/each}}", { l: [{ n: "a" }, { n: "b" }] }), "a-b-");
});
test("each with this and @index", () => {
  assert.equal(render("{{#each l}}{{@index}}={{this}} {{/each}}", { l: ["a", "b"] }), "0=a 1=b ");
});
test("nested each inside if, root ctx visible inside each", () => {
  assert.equal(render("{{#if l}}{{#each l}}{{root}}{{this}}{{/each}}{{/if}}", { l: [1, 2], root: "r" }), "r1r2");
});
test("stray {{ throws", () => {
  assert.throws(() => render("a {{ b", {}), RenderError);
  assert.throws(() => render("{{#if a}}x", { a: 1 }), RenderError);
  assert.throws(() => render("x{{/if}}", {}), RenderError);
});
test("${{ passes through untouched", () => {
  const t = "run: echo ${{ github.sha }} ${VAR}\n";
  assert.equal(render(t, {}), t);
  assert.equal(render("${{ x }} {{a}}", { a: "1" }), "${{ x }} 1");
});
test("text is otherwise byte-for-byte", () => {
  const t = "  <b>&</b>\n\t\"q\"\n";
  assert.equal(render(t + "{{a}}", { a: "<&>" }), t + "<&>");
});
