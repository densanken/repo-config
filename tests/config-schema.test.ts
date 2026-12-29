import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { repoSchema, settingsSchema, supplementalSchema } from "../scripts/config-schema.ts";

const load = (path: string): unknown => parse(readFileSync(path, "utf8"));

describe("checked-in config", () => {
  it("settings.yml is valid", () => {
    settingsSchema.parse(load(".github/settings.yml"));
  });

  it("supplemental.yml is valid", () => {
    supplementalSchema.parse(load(".github/supplemental.yml"));
  });

  it.each(readdirSync(".github/repos"))("repos/%s is valid", (file) => {
    repoSchema.parse(load(`.github/repos/${file}`));
  });
});

describe("schema", () => {
  it.each([
    ["an unknown key", { repository: { has_wikii: true } }],
    ["a wrong type", { repository: { has_wiki: "true" } }],
    ["an unknown value", { repository: { squash_merge_commit_title: "TITLE" } }],
    ["an unknown section", { branches: [] }],
    ["a ruleset without a name", { rulesets: [{}] }],
    ["duplicate ruleset names", { rulesets: [{ name: "main" }, { name: "main" }] }],
  ])("rejects %s", (_, config) => {
    expect(repoSchema.safeParse(config).success).toBe(false);
  });

  it("rejects rulesets in settings.yml", () => {
    expect(settingsSchema.safeParse({ repository: {}, rulesets: [] }).success).toBe(false);
  });
});
