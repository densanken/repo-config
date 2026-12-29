import { readFileSync } from "node:fs";

import { Octokit } from "octokit";
import { parse } from "yaml";

import { supplementalSchema } from "./config-schema.ts";

import type { SupplementalSettings } from "./config-schema.ts";

/** 現在の値と違う項目だけを更新し、更新した項目を返す */
export const syncRepo = async (
  octokit: Octokit,
  owner: string,
  name: string,
  want: SupplementalSettings,
) => {
  const { repository } = await octokit.graphql<{
    repository: {
      id: string;
      issueCreationPolicy: string;
      hasDiscussionsEnabled: boolean;
      forkingAllowed: boolean;
    };
  }>(
    `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id issueCreationPolicy hasDiscussionsEnabled forkingAllowed } }`,
    { owner, name },
  );
  const current = {
    issue_creation_policy: repository.issueCreationPolicy,
    has_discussions: repository.hasDiscussionsEnabled,
    allow_forking: repository.forkingAllowed,
  };
  const changes = Object.fromEntries(
    Object.entries(want).filter(([key, value]) => current[key as keyof typeof current] !== value),
  ) as SupplementalSettings;
  const { issue_creation_policy, has_discussions, allow_forking } = changes;
  if (issue_creation_policy !== undefined || has_discussions !== undefined) {
    await octokit.graphql(
      `mutation($input: UpdateRepositoryInput!) { updateRepository(input: $input) { repository { id } } }`,
      {
        input: {
          repositoryId: repository.id,
          issueCreationPolicy: issue_creation_policy,
          hasDiscussionsEnabled: has_discussions,
        },
      },
    );
  }
  if (allow_forking !== undefined)
    await octokit.rest.repos.update({ owner, repo: name, allow_forking });
  return changes;
};

if (import.meta.main) {
  const { defaults, repos: overrides } = supplementalSchema.parse(
    parse(readFileSync(".github/supplemental.yml", "utf8")),
  );
  const octokit = new Octokit({ auth: process.env.GH_TOKEN });
  const repos = await octokit.paginate(octokit.rest.apps.listReposAccessibleToInstallation, {
    per_page: 100,
  });
  for (const { owner, name, archived } of repos) {
    if (archived) continue;
    try {
      const changes = await syncRepo(octokit, owner.login, name, {
        ...defaults,
        ...overrides[name],
      });
      if (Object.keys(changes).length > 0) console.log(`${name}: ${JSON.stringify(changes)}`);
    } catch (error) {
      console.error(`${name}: ${String(error)}`);
      process.exitCode = 1;
    }
  }
}
