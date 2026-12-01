// Starts the Foundry test instance with the test world and keeps it running, so
// test runs reuse it instead of starting their own. Stop it with Ctrl+C.
// Playwright uses the same command when nothing is running (see playwright.config.js).
const { spawn } = require("child_process");
const { FOUNDRY_URL, FOUNDRY_APP_PATH, FOUNDRY_DATA_PATH, TEST_WORLD_ID, assertTestDataPath, syncTestInstall } = require("./test-environment");

const getServerArgs = () => [
    "main.js",
    `--dataPath=${FOUNDRY_DATA_PATH}`,
    `--port=${new URL(FOUNDRY_URL).port}`,
    `--world=${TEST_WORLD_ID}`,
];

module.exports = { getServerArgs };

if (require.main === module)
{
    assertTestDataPath();
    const changed = syncTestInstall();
    if (changed.length) console.log(`Updated the test install: ${changed.join(", ")}`);
    console.log(`Starting the Foundry test instance at ${FOUNDRY_URL}...`);
    const server = spawn(process.execPath, getServerArgs(), { cwd: FOUNDRY_APP_PATH, stdio: "inherit" });
    server.on("exit", code => process.exit(code ?? 0));
}
