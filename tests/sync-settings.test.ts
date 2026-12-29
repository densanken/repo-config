import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { text } from "node:stream/consumers";

import { expect, it } from "vitest";

import type { AddressInfo } from "node:net";

const file = (yaml: string) => ({ content: Buffer.from(yaml).toString("base64") });
const repo = (name: string) => ({ name, owner: { login: "densanken" }, default_branch: "main" });
const admin = "/api/v3/repos/densanken/repo-config";
const example = "/api/v3/repos/densanken/example";

// App の秘密鍵が必要な API（/app など）を含め、ここに無いパスは 404 を返す
const responses: Record<string, unknown> = {
  "/api/v3/installation/repositories": {
    total_count: 2,
    repositories: [repo("repo-config"), repo("example")],
  },
  [`${admin}/contents/.github%2Fsettings.yml`]: file("repository: { has_wiki: false }"),
  [`${admin}/contents/.github`]: [{ name: "repos", sha: "repos" }],
  [`${admin}/git/trees/repos`]: { tree: [{ path: "example.yml" }] },
  [`${admin}/contents/.github%2Frepos%2Fexample.yml`]: file(
    "rulesets: [{ name: main, enforcement: active }]",
  ),
  [admin]: { ...repo("repo-config"), has_wiki: true },
  [example]: { ...repo("example"), has_wiki: true },
  [`${example}/rulesets`]: [],
};

const runSync = async (responses: Record<string, unknown>) => {
  const writes: unknown[] = [];
  const authorizations = new Set<string | undefined>();
  const server = createServer((request, response) => {
    void text(request).then((body) => {
      const path = request.url?.split("?")[0] ?? "";
      authorizations.add(request.headers.authorization);
      if (request.method !== "GET") writes.push([request.method, path, JSON.parse(body)]);
      response.writeHead(path in responses ? 200 : 404, { "content-type": "application/json" });
      response.end(JSON.stringify(responses[path] ?? {}));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const sync = spawn(process.execPath, ["scripts/sync-settings.ts"], {
    stdio: "inherit",
    env: {
      GH_TOKEN: "app-token",
      GH_ORG: "densanken",
      ADMIN_REPO: "repo-config",
      GHE_HOST: `127.0.0.1:${(server.address() as AddressInfo).port}`,
      GHE_PROTOCOL: "http",
    },
  });
  const [exitCode] = (await once(sync, "exit")) as [number | null];
  server.close();
  return { exitCode, authorizations: [...authorizations], writes };
};

// Renovate が Safe Settings を更新したときに、scripts/sync-settings.ts が動かなくなっていないかを確かめる
it("applies the settings with only an App token", async () => {
  const { exitCode, authorizations, writes } = await runSync(responses);
  expect(exitCode).toBe(0);
  expect(authorizations).toEqual(["token app-token"]);
  expect(writes).toHaveLength(3);
  expect(writes).toContainEqual(["PATCH", admin, expect.objectContaining({ has_wiki: false })]);
  expect(writes).toContainEqual(["PATCH", example, expect.objectContaining({ has_wiki: false })]);
  expect(writes).toContainEqual([
    "POST",
    `${example}/rulesets`,
    expect.objectContaining({ name: "main", enforcement: "active" }),
  ]);
}, 30_000);

it("exits with an error when a repository cannot be synced", async () => {
  const { [`${example}/rulesets`]: _, ...rest } = responses;
  const { exitCode } = await runSync(rest);
  expect(exitCode).toBe(1);
}, 30_000);
