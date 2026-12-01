// Runs once before the browser suite: resets the test world to its seeded state,
// and stops the run if the server loaded an older module.json than the repo's.
// Set FN_SKIP_SEED=1 to rerun a few tests quickly against the current state.
const { seedTestWorld } = require("./seed/seed-world");
const { summarizeManifest, getRepoManifestSummary } = require("./test-environment");

module.exports = async () =>
{
    if (process.env.FN_SKIP_SEED === "1")
    {
        console.log("Skipping the test world seed (FN_SKIP_SEED=1).");
        return;
    }

    const started = Date.now();
    const summary = await seedTestWorld();
    console.log(`Seeded the test world in ${((Date.now() - started) / 1000).toFixed(1)}s.`);

    // Scripts are read from disk on every page load, but Foundry reads module.json only at startup.
    if (summarizeManifest(summary.module) !== getRepoManifestSummary())
    {
        throw new Error("The test instance loaded an older module.json than the repo's. Stop the Foundry test instance and run the tests again; Playwright will start a fresh one.");
    }
};
