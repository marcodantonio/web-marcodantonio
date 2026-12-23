import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionary } from "../content/i18n/index.ts";
import { projectTags, skillGroups } from "../content/site.ts";
import { preferredLang } from "../lib/locale.ts";

const shape = (value) => (value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)])) : typeof value);

test("both languages have the same texts, and the facts have a text for each entry", () => {
  assert.deepEqual(shape(dictionary.it), shape(dictionary.en));
  assert.equal(projectTags.length, dictionary.en.projects.items.length);
  skillGroups.forEach(({ category }) => assert.ok(dictionary.it.skills.categories[category]));
});

test("the choice of the visitor wins, then the browser, and a crawler stays on the page it asked for", () => {
  assert.equal(preferredLang(undefined, null), "it");
  assert.equal(preferredLang("it", "en-US,en;q=0.9"), "it");
  assert.equal(preferredLang("en", "it-IT"), "en");
  assert.equal(preferredLang("xx", "fr-FR,fr;q=0.9,en;q=0.8"), "en");
  assert.equal(preferredLang(undefined, "it-IT,it;q=0.9,en;q=0.8"), "it");
  assert.equal(preferredLang(undefined, "en-US,en;q=0.9,it;q=0.8"), "en");
  assert.equal(preferredLang(undefined, "*"), "it");
});
