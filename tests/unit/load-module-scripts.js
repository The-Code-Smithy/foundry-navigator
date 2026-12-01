// Lets Node import the module's browser scripts. They are ES modules, but this
// package is CommonJS, so Node would read them as CommonJS. Loaded with
// `node --require` before the unit tests.
const fs = require("fs");
const path = require("path");
const { registerHooks } = require("node:module");
const { fileURLToPath } = require("node:url");

const scriptsFolder = path.resolve(__dirname, "..", "..", "scripts") + path.sep;

registerHooks({
    load(url, context, nextLoad)
    {
        if (url.startsWith("file:") && fileURLToPath(url).startsWith(scriptsFolder))
        {
            return { format: "module", source: fs.readFileSync(fileURLToPath(url), "utf8"), shortCircuit: true };
        }
        return nextLoad(url, context);
    },
});
