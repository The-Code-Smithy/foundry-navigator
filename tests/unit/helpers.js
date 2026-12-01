// Shared helpers for the Node unit tests.
const path = require("path");
const { pathToFileURL } = require("node:url");

const repoRoot = path.resolve(__dirname, "..", "..");

// Imports one of the module's scripts, such as "scripts/sheettabs/attack-count.js".
const importScript = relativePath => import(pathToFileURL(path.join(repoRoot, relativePath)).href);

// Runs fn with Foundry globals such as canvas or CONFIG faked, then restores them.
function withGlobals(globals, fn)
{
    const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    Object.assign(globalThis, globals);
    try
    {
        return fn();
    }
    finally
    {
        for (const [key, descriptor] of Object.entries(previous))
        {
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else delete globalThis[key];
        }
    }
}

const FRIENDLY = 1;
const NEUTRAL = 0;
const HOSTILE = -1;

// A canvas with these tokens on a 100-pixel, 5-foot grid.
const sceneWith = (placeables, controlled = []) =>
    ({ tokens: { placeables, controlled }, grid: { size: 100 }, scene: { grid: { distance: 5 } } });

module.exports = { repoRoot, importScript, withGlobals, sceneWith, FRIENDLY, NEUTRAL, HOSTILE };
