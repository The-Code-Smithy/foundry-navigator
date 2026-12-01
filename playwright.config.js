// Browser tests against a local Foundry test instance.
//
// Before a run, the repo's module files are copied into the test install, so the
// tests never run stale code. Playwright starts Foundry if nothing is listening
// at FOUNDRY_URL, and reuses an instance that is already running: start one with
// `npm run test:server` to skip the startup wait on every run. Then the
// disposable "foundry-navigator-tests" world is reset; the seed refuses any other
// world. Settings are in tests/test-environment.js.
//
// - FN_SKIP_SEED=1     skip the reset, for quick reruns of a few tests
// - FN_BROWSER_LOGS=1  print the browser console in the terminal
const { defineConfig } = require("@playwright/test");
const { FOUNDRY_URL, FOUNDRY_APP_PATH, syncTestInstall } = require("./tests/test-environment");
const { getServerArgs } = require("./tests/start-test-server");

// Test workers load this file too; only the main process copies files.
if (!process.env.TEST_WORKER_INDEX)
{
    const changed = syncTestInstall();
    if (changed.length) console.log(`Updated the test install: ${changed.join(", ")}`);
}

module.exports = defineConfig({
    testDir: "./tests/playwright",
    globalSetup: require.resolve("./tests/global-setup.js"),
    timeout: 60_000,
    workers: 1,
    expect: {
        timeout: 10_000,
    },
    webServer: {
        command: ["node", ...getServerArgs()].map(arg => `"${arg}"`).join(" "),
        cwd: FOUNDRY_APP_PATH,
        url: `${FOUNDRY_URL}/api/status`,
        reuseExistingServer: true,
        timeout: 120_000,
        stdout: "ignore",
        stderr: "pipe",
    },
    use: {
        baseURL: FOUNDRY_URL,
        // Full Chromium in new headless mode. The default headless shell was about
        // three times slower here because of how it renders Foundry's canvas.
        // Add --headed to the test command to watch a run.
        headless: true,
        channel: "chromium",
        viewport: {
            width: 1024,
            height: 768,
        },
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        video: "off",
    },
});
