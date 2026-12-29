import { createRequire } from "node:module";

interface GitHub {
  paginate: unknown;
  rest: { apps: { getAuthenticated: unknown } };
}
interface Robot {
  auth: (installationId?: number) => Promise<GitHub>;
}

// Safe Settings の full-sync.js は App の秘密鍵を必要とするので、発行済みの App トークンで同じ同期を行う
// Safe Settings の内部に依存しているため、更新で動かなくなると tests/sync-settings.test.ts が失敗する
const require = createRequire(import.meta.resolve("safe-settings"));
const { createProbot } = require("probot") as {
  createProbot: (options: { overrides: { githubToken?: string } }) => {
    ready: () => Promise<Robot>;
  };
};
const safeSettings = require("safe-settings") as (
  robot: Robot,
  options: object,
) => { syncInstallation: () => Promise<{ errors: unknown[] }> };

const { GH_TOKEN, GH_ORG } = process.env;
const robot = await createProbot({ overrides: { githubToken: GH_TOKEN } }).ready();
const auth = robot.auth.bind(robot);

// App トークンでは呼べない API（GET /app/installations と GET /app）だけを置き換える
robot.auth = async (installationId) => {
  const github = await auth(installationId);
  if (installationId === undefined) {
    // トークンは発行済みなので、id は 0 以外なら何でもよい
    const installation = { id: 1, account: { login: GH_ORG } };
    github.paginate = () => Promise.resolve([installation]);
  } else {
    github.rest.apps.getAuthenticated = () => Promise.resolve({ data: {} });
  }
  return github;
};

const { errors } = await safeSettings(robot, {}).syncInstallation();
if (errors.length > 0) process.exitCode = 1;
