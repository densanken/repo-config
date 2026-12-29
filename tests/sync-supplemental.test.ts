import { expect, it, vi } from "vitest";

import { syncRepo } from "../scripts/sync-supplemental.ts";

import type { SupplementalSettings } from "../scripts/config-schema.ts";
import type { Octokit } from "octokit";

const run = async (want: SupplementalSettings) => {
  const graphql = vi.fn().mockResolvedValue({
    repository: {
      id: "id",
      issueCreationPolicy: "ALL",
      hasDiscussionsEnabled: false,
      forkingAllowed: false,
    },
  });
  const update = vi.fn();
  const octokit = { graphql, rest: { repos: { update } } } as unknown as Octokit;
  const changes = await syncRepo(octokit, "densanken", "example", want);
  return { changes, graphql, update };
};

it("writes nothing when the settings already match", async () => {
  const { changes, graphql, update } = await run({
    issue_creation_policy: "ALL",
    has_discussions: false,
    allow_forking: false,
  });
  expect(changes).toEqual({});
  expect(graphql).toHaveBeenCalledOnce();
  expect(update).not.toHaveBeenCalled();
});

it("writes only the settings that differ", async () => {
  const { changes, graphql, update } = await run({
    issue_creation_policy: "COLLABORATORS_ONLY",
    has_discussions: false,
    allow_forking: true,
  });
  expect(changes).toEqual({ issue_creation_policy: "COLLABORATORS_ONLY", allow_forking: true });
  expect(graphql).toHaveBeenLastCalledWith(expect.stringContaining("mutation"), {
    input: { repositoryId: "id", issueCreationPolicy: "COLLABORATORS_ONLY" },
  });
  expect(update).toHaveBeenCalledExactlyOnceWith({
    owner: "densanken",
    repo: "example",
    allow_forking: true,
  });
});
