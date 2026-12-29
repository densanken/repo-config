import { z } from "zod";

const repository = z
  .strictObject({
    allow_merge_commit: z.boolean(),
    allow_squash_merge: z.boolean(),
    allow_rebase_merge: z.boolean(),
    allow_auto_merge: z.boolean(),
    allow_update_branch: z.boolean(),
    delete_branch_on_merge: z.boolean(),
    has_issues: z.boolean(),
    has_projects: z.boolean(),
    has_wiki: z.boolean(),
    pull_request_creation_policy: z.enum(["all", "collaborators_only"]),
    merge_commit_title: z.enum(["PR_TITLE", "MERGE_MESSAGE"]),
    merge_commit_message: z.enum(["PR_BODY", "PR_TITLE", "BLANK"]),
    squash_merge_commit_title: z.enum(["PR_TITLE", "COMMIT_OR_PR_TITLE"]),
    squash_merge_commit_message: z.enum(["PR_BODY", "COMMIT_MESSAGES", "BLANK"]),
  })
  .partial();

// 同名の Ruleset があると、Safe Settings は片方しか反映できない
const rulesets = z
  .array(z.looseObject({ name: z.string().min(1) }))
  .refine((list) => new Set(list.map((ruleset) => ruleset.name)).size === list.length, {
    error: "ruleset names must be unique",
  });

const supplementalSettings = z
  .strictObject({
    issue_creation_policy: z.enum(["ALL", "COLLABORATORS_ONLY"]),
    has_discussions: z.boolean(),
    allow_forking: z.boolean(),
  })
  .partial();

export type SupplementalSettings = z.infer<typeof supplementalSettings>;

/** .github/settings.yml、ここに rulesets を書くと Org Ruleset になるので許可しない */
export const settingsSchema = z.strictObject({ repository });

/**
 * .github/repos/<repo>.yml
 * labels や teams などを足すと、YAML に無い既存の項目は同期で削除される
 * 残したいときは settings.yml の additive_plugins も使えるようにすること
 */
export const repoSchema = z.strictObject({ repository, rulesets }).partial();

/** .github/supplemental.yml */
export const supplementalSchema = z.strictObject({
  defaults: supplementalSettings,
  repos: z.record(z.string(), supplementalSettings),
});
