// The test and expect every browser spec imports, with the shared page setup.
const base = require("@playwright/test");

const TEST_USER_NAME = "Tester The Brave";
const TEST_ACTOR_NAME = "Tester The Brave";

// Each test gets a fresh browser profile, which would otherwise open the
// first-run setup dialog on top of the sheet.
async function skipFirstRunDialog(page)
{
    await page.addInitScript(() => localStorage.setItem("foundry-navigator.firstRunSetupVersion", "999"));
}

const test = base.test.extend({
    page: async ({ page }, use) =>
    {
        await skipFirstRunDialog(page);

        // Page errors always reach the terminal; set FN_BROWSER_LOGS=1 to see all browser console output too.
        page.on("pageerror", error => console.log(`[pageerror] ${error?.message ?? error}`));
        if (process.env.FN_BROWSER_LOGS === "1")
        {
            page.on("console", message => console.log(`[browser:${message.type()}] ${message.text()}`));
        }

        await use(page);
    },
});

module.exports = {
    test,
    expect: base.expect,
    TEST_USER_NAME,
    TEST_ACTOR_NAME,
    skipFirstRunDialog,
};
