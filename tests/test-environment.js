// Where the Foundry test instance lives, and keeping its copy of the module current.
//
// Environment:
// - FOUNDRY_URL        default http://localhost:30001 (never your real install)
// - FOUNDRY_APP_PATH   Foundry's app folder, default C:\foundry\14370
// - FOUNDRY_DATA_PATH  the test data folder, default C:\foundry\data-14.370
const fs = require("fs");
const path = require("path");

const FOUNDRY_URL = process.env.FOUNDRY_URL ?? "http://localhost:30001";
const FOUNDRY_APP_PATH = process.env.FOUNDRY_APP_PATH ?? "C:\\foundry\\14370";
const FOUNDRY_DATA_PATH = process.env.FOUNDRY_DATA_PATH ?? "C:\\foundry\\data-14.370";
const TEST_WORLD_ID = "foundry-navigator-tests";

const REPO_ROOT = path.resolve(__dirname, "..");
const MODULE_FILES = ["module.json", "README.md", "README.html", "CHANGELOG.md", "LICENSE"];
const MODULE_FOLDERS = ["scripts", "styles"];

// The real install's data folder must never host the test run.
function assertTestDataPath()
{
    const realDataPath = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "FoundryVTT") : null;
    const dataPath = path.resolve(FOUNDRY_DATA_PATH).toLowerCase();
    if (realDataPath && (dataPath === path.resolve(realDataPath).toLowerCase() || dataPath.startsWith(path.resolve(realDataPath).toLowerCase() + path.sep)))
    {
        throw new Error(`FOUNDRY_DATA_PATH points at the real Foundry data folder (${realDataPath}). Use a separate test data folder.`);
    }
}

const listFiles = folder => fs.existsSync(folder)
    ? fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => path.relative(folder, path.join(entry.parentPath ?? entry.path, entry.name)))
    : [];

// Copies the module from the repo into the test install, writing only files that
// differ and removing files the repo no longer has. Returns the changed paths.
function syncTestInstall()
{
    assertTestDataPath();
    const installPath = path.join(FOUNDRY_DATA_PATH, "Data", "modules", "foundry-navigator");
    if (!fs.existsSync(installPath))
    {
        throw new Error(`The test install has no Foundry Navigator folder at ${installPath}.`);
    }

    const changed = [];
    const copyIfDifferent = relativePath =>
    {
        const source = path.join(REPO_ROOT, relativePath);
        const target = path.join(installPath, relativePath);
        const content = fs.readFileSync(source);
        if (fs.existsSync(target) && content.equals(fs.readFileSync(target))) return;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
        changed.push(relativePath);
    };

    for (const file of MODULE_FILES) copyIfDifferent(file);
    for (const folder of MODULE_FOLDERS)
    {
        const repoFiles = new Set(listFiles(path.join(REPO_ROOT, folder)));
        for (const file of repoFiles) copyIfDifferent(path.join(folder, file));
        for (const file of listFiles(path.join(installPath, folder)))
        {
            if (repoFiles.has(file)) continue;
            fs.rmSync(path.join(installPath, folder, file));
            changed.push(`${path.join(folder, file)} (removed)`);
        }
    }
    return changed;
}

// The manifest fields Foundry reads only at startup. The same summary is built in
// the browser from game.modules, so a stale server shows up as a mismatch.
// Foundry prefixes the paths with the module's folder.
const summarizeManifest = manifest =>
{
    const toRepoPath = file => String(file?.src ?? file).replace(/^modules\/foundry-navigator\//, "");
    return JSON.stringify({
        version: manifest.version,
        esmodules: [...(manifest.esmodules ?? [])].map(toRepoPath),
        scripts: [...(manifest.scripts ?? [])].map(toRepoPath),
        styles: [...(manifest.styles ?? [])].map(toRepoPath),
    });
};

const getRepoManifestSummary = () =>
    summarizeManifest(JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "module.json"), "utf8")));

module.exports = {
    FOUNDRY_URL,
    FOUNDRY_APP_PATH,
    FOUNDRY_DATA_PATH,
    TEST_WORLD_ID,
    assertTestDataPath,
    syncTestInstall,
    summarizeManifest,
    getRepoManifestSummary,
};
