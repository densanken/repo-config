import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { resolveRuleset, resolveRulesets, updateRuleset } from "../scripts/generate-rulesets.ts";

describe("ruleset generation", () => {
  it("replaces arrays and merges rules by type", () => {
    const template = {
      conditions: { include: ["main", "other"] },
      rules: [
        { type: "pull_request", parameters: { count: 0, enabled: true } },
        { type: "checks", parameters: { checks: ["old"] } },
      ],
    };
    expect(
      resolveRuleset(template, {
        conditions: { include: ["main"] },
        rules: {
          pull_request: { parameters: { count: 1 } },
          checks: { parameters: { checks: ["new"] } },
        },
      }),
    ).toEqual({
      conditions: { include: ["main"] },
      rules: [
        { type: "pull_request", parameters: { count: 1, enabled: true } },
        { type: "checks", parameters: { checks: ["new"] } },
      ],
    });
    expect(template.conditions.include).toEqual(["main", "other"]);
  });

  it("rejects unknown override keys and rule types", () => {
    const template = { rules: [{ type: "pull_request", parameters: { count: 0 } }] };
    expect(() => resolveRuleset(template, { typo: true })).toThrow("Unknown override key");
    expect(() => resolveRuleset(template, { rules: { typo: {} } })).toThrow("Unknown rule types");
  });

  it("replaces the rule list when an override supplies an array", () => {
    const template = { rules: [{ type: "checks" }] };
    expect(resolveRuleset(template, { rules: [{ type: "copilot_code_review" }] })).toEqual({
      rules: [{ type: "copilot_code_review" }],
    });
  });

  it("resolves one ruleset or a list of rulesets per repository", () => {
    const templates = {
      main: { name: "main", rules: [] },
      deploy: { name: "deploy", rules: [], bypass_actors: [] },
    };
    expect(resolveRulesets(templates, "repo", { template: "main" })).toEqual([templates.main]);
    expect(
      resolveRulesets(templates, "repo", [
        { template: "main" },
        { template: "deploy", bypass_actors: [{ actor_id: 1 }] },
      ]),
    ).toEqual([templates.main, { ...templates.deploy, bypass_actors: [{ actor_id: 1 }] }]);
    expect(() => resolveRulesets(templates, "repo", [{ template: "typo" }])).toThrow(
      "Unknown template for repo",
    );
  });

  it.each(["rulesets", "'rulesets'", '"rulesets"'])(
    "marks %s and preserves repository comments when regenerated",
    (key) => {
      const source = `repository:\n  # repository comment\n  has_projects: true\n${key}: []\n`;
      const expected = [{ name: "main" }];
      const output = updateRuleset(source, expected);
      expect(output).toContain(
        "# この rulesets はスクリプトによって生成されるため直接編集しないでください",
      );
      expect(output).toContain(
        "# .github/rulesets/templates.yml と .github/rulesets/repos.yml を編集し、pnpm run rulesets:generate を実行してください",
      );
      expect(output).toContain("# repository comment");
      expect(updateRuleset(output, expected)).toBe(output);
    },
  );

  it("generates a file that does not exist yet", () => {
    expect(parse(updateRuleset("", [{ name: "main" }]))).toEqual({ rulesets: [{ name: "main" }] });
  });
});
