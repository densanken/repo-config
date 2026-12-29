import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import { parse, parseDocument } from "yaml";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const marker = "この rulesets はスクリプトによって生成されるため直接編集しないでください";
const warning = `# ${marker}\n# .github/rulesets/templates.yml と .github/rulesets/repos.yml を編集し、pnpm run rulesets:generate を実行してください`;
const reposDir = ".github/repos";

// 配列は置き換え、オブジェクトだけを再帰的に上書きする
export const overlay = (base: unknown, changes: unknown): unknown => {
  if (!isRecord(base) || !isRecord(changes)) return changes;
  const result = { ...base };
  for (const [key, value] of Object.entries(changes)) {
    if (!Object.hasOwn(base, key)) throw new Error(`Unknown override key: ${key}`);
    result[key] = overlay(base[key], value);
  }
  return result;
};

export const resolveRuleset = (template: unknown, override: unknown): unknown => {
  if (!isRecord(template) || !Array.isArray(template.rules) || !isRecord(override))
    throw new Error("Invalid ruleset template or override");
  const { rules, ...other } = override;
  const resolved = overlay(template, other);
  if (!isRecord(resolved)) throw new Error("Invalid ruleset");
  if (rules !== undefined) {
    if (Array.isArray(rules)) {
      resolved.rules = rules;
      return resolved;
    }
    if (!isRecord(rules)) throw new Error("rules overrides must be an object or array");
    const remaining = new Set(Object.keys(rules));
    resolved.rules = template.rules.map((rule: unknown) => {
      if (!isRecord(rule) || typeof rule.type !== "string") throw new Error("Invalid rule");
      if (!Object.hasOwn(rules, rule.type)) return rule;
      remaining.delete(rule.type);
      return overlay(rule, rules[rule.type]);
    });
    if (remaining.size) throw new Error(`Unknown rule types: ${[...remaining].join(", ")}`);
  }
  return resolved;
};

// 1 つならオブジェクト、複数なら配列で書く
export const resolveRulesets = (
  templates: Record<string, unknown>,
  repo: string,
  value: unknown,
): unknown[] =>
  (Array.isArray(value) ? value : [value]).map((entry: unknown) => {
    if (!isRecord(entry)) throw new Error(`Invalid repo: ${repo}`);
    const { template, ...override } = entry;
    if (typeof template !== "string" || !Object.hasOwn(templates, template))
      throw new Error(`Unknown template for ${repo}`);
    return resolveRuleset(templates[template], override);
  });

export const updateRuleset = (content: string, expected: unknown[]) => {
  const doc = parseDocument(content);
  if (doc.errors[0]) throw doc.errors[0];
  // 同じテンプレートを複数回使っても、読みにくい YAML のエイリアスにしない
  doc.set("rulesets", doc.createNode(expected, { aliasDuplicateObjects: false }));
  const output = doc.toString({ lineWidth: 0 }).replace(`${warning}\n`, "");
  return output.replace(/^(?:rulesets|"rulesets"|'rulesets'):/mu, `${warning}\n$&`);
};

export const generate = (check: boolean) => {
  const templates: unknown = parse(readFileSync(".github/rulesets/templates.yml", "utf8"));
  const repos: unknown = parse(readFileSync(".github/rulesets/repos.yml", "utf8"));
  if (!isRecord(templates) || !isRecord(repos)) throw new Error("Invalid ruleset source");
  const pending = new Map<string, string>();
  for (const [name, value] of Object.entries(repos)) {
    if (!/^[a-zA-Z0-9_.-]+$/u.test(name)) throw new Error(`Invalid repo: ${name}`);
    const expected = resolveRulesets(templates, name, value);
    const path = `${reposDir}/${name}.yml`;
    const content = existsSync(path) ? readFileSync(path, "utf8") : "";
    const doc = parseDocument(content);
    if (doc.errors[0]) throw doc.errors[0];
    const current: unknown = doc.toJS() ?? {};
    if (!isRecord(current)) throw new Error(`${path}: invalid document`);
    if (check) {
      if (!content.includes(warning) || !isDeepStrictEqual(current.rulesets, expected))
        throw new Error(`${path}: generated rulesets are out of date`);
    } else {
      pending.set(path, updateRuleset(content, expected));
    }
  }
  for (const file of readdirSync(reposDir)) {
    if (!file.endsWith(".yml")) continue;
    if (
      !Object.hasOwn(repos, file.slice(0, -4)) &&
      readFileSync(`${reposDir}/${file}`, "utf8").includes(marker)
    )
      throw new Error(`${reposDir}/${file}: generated ruleset has no source`);
  }
  for (const [path, content] of pending) writeFileSync(path, content);
};

if (import.meta.main) generate(process.argv.includes("--check"));
