// Keyboard flows through the module's windows: pickers, roll windows and results.
const { expect } = require("./fixtures");
const { SHEETS, openSheetTab } = require("./sheets");
const { forceHighRolls, lowerHostileArmorClass } = require("./world");

async function expectFocusInside(page, container)
{
    await expect(container).toBeVisible();
    await page.waitForFunction((element) =>
    {
        if (!(element instanceof HTMLElement)) return false;
        const activeElement = document.activeElement;
        return activeElement instanceof HTMLElement && element.contains(activeElement);
    }, await container.elementHandle(), { timeout: 25000 });
}

async function expectTargetPickerReady(page)
{
    const targetPickerForm = page.locator(".fn-target-picker__form").filter({ visible: true }).last();
    await expectFocusInside(page, targetPickerForm);

    const firstTargetChoice = targetPickerForm.locator('input[name="fn-target-choice"]').first();
    await expect(firstTargetChoice).toBeVisible({ timeout: 25000 });
    await expect(firstTargetChoice).toBeFocused({ timeout: 25000 });

    return targetPickerForm;
}

const getWeaponPicker = page => page.locator(".fn-weapon-picker__form").filter({ visible: true }).last();

async function chooseNormalRoll(page)
{
    const normalButton = page.getByRole("button", { name: /Normal/i }).last();
    await expect(normalButton).toBeVisible({ timeout: 25000 });
    await normalButton.click();
}

// Initiative and attack roll windows open with focus on Normal; Enter rolls.
async function rollNormalWithEnter(page)
{
    const normalButton = page.locator(".application.roll-configuration").getByRole("button", { name: /normal/i });
    await expect(normalButton).toBeFocused({ timeout: 25000 });
    await page.keyboard.press("Enter");
}

// Attacks Test Goblin from a character sheet with the keyboard, through to the damage roll.
async function attackGoblinFromSheet(page, sheetKind = SHEETS.tidy)
{
    await forceHighRolls(page);
    await lowerHostileArmorClass(page);

    const sheet = await openSheetTab(page, sheetKind, /^Inventory$/i);
    const useButton = sheetKind.useControl(sheet, "Longsword");
    await useButton.focus();
    await expect(useButton).toBeFocused();

    await page.keyboard.down("Enter");
    const targetPicker = await expectTargetPickerReady(page);
    await page.keyboard.up("Enter");
    await expect(targetPicker.locator('input[name="fn-target-choice"]')).toHaveCount(1);
    await targetPicker.locator('button[type="submit"], .dialog-buttons button').last().click();

    await chooseNormalRoll(page);

    const damageButton = page.getByRole("button", { name: /damage/i }).filter({ visible: true }).last();
    await expect(damageButton).toBeVisible({ timeout: 25000 });
    await damageButton.click();

    const damageNormalButton = page.getByRole("button", { name: /Normal/i }).filter({ visible: true }).last();
    await expect(damageNormalButton).toBeVisible({ timeout: 25000 });
    await damageNormalButton.click();

    return useButton;
}

// Weapon picker, target picker, Normal roll, then closes the "Attack Missed" window.
async function makeMissedAttack(page, weaponName = null)
{
    const weaponPicker = getWeaponPicker(page);
    await expect(weaponPicker).toBeVisible({ timeout: 25000 });
    if (weaponName) await weaponPicker.getByRole("radio", { name: new RegExp(`^${weaponName}`) }).check();
    await weaponPicker.locator('button[type="submit"]').click();
    await finishMissedAttack(page);
}

// Target picker, Normal roll, then closes the "Attack Missed" window.
async function finishMissedAttack(page)
{
    const targetPicker = await expectTargetPickerReady(page);
    await targetPicker.locator('button[type="submit"]').click();
    await rollNormalWithEnter(page);

    const result = page.locator(".fn-attack-result");
    await expect(result.locator(".window-title")).toHaveText("Attack Missed", { timeout: 25000 });
    await expect(result.getByRole("button", { name: "Close", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(result).toHaveCount(0);
}

const POTION = { itemName: "Potion of Healing", tabName: /^Inventory$/i, confirmName: "Use Ability" };
const CURE_WOUNDS = { itemName: "Cure Wounds", tabName: /^Spells$/i, confirmName: "Cast Spell" };

// Uses a healing item on the named token with the keyboard, through to the healing roll.
async function useHealingItemOn(page, { itemName, tabName, confirmName }, targetName, sheetKind = SHEETS.tidy)
{
    const sheet = await openSheetTab(page, sheetKind, tabName);
    const useButton = sheetKind.useControl(sheet, itemName);
    await useButton.focus();
    await expect(useButton).toBeFocused();

    await page.keyboard.down("Enter");
    const targetPicker = await expectTargetPickerReady(page);
    await page.keyboard.up("Enter");
    const choice = name => targetPicker.locator(`input[name="fn-target-choice"][aria-label^="${name}."]`);
    await expect(choice("Test Goblin")).toHaveCount(0);
    await expect(choice("Test Commoner")).toHaveCount(1);
    await choice(targetName).check();
    await targetPicker.locator('button[type="submit"], .dialog-buttons button').last().click();

    const confirmButton = page.locator(".application.activity-usage").getByRole("button", { name: confirmName });
    await expect(confirmButton).toBeFocused({ timeout: 25000 });
    await page.keyboard.press("Enter");

    const rollButton = page.locator(".application.roll-configuration").getByRole("button", { name: "Roll" });
    await expect(rollButton).toBeFocused({ timeout: 25000 });
    await page.keyboard.press("Enter");

    return useButton;
}

async function closeItemUseWindows(page)
{
    await page.evaluate(async () =>
    {
        for (const app of [...foundry.applications.instances.values()])
        {
            if (/activity-usage|roll-configuration/.test(app.element?.className ?? "")) await app.close();
        }
    });
}

module.exports = {
    expectFocusInside,
    expectTargetPickerReady,
    getWeaponPicker,
    chooseNormalRoll,
    rollNormalWithEnter,
    attackGoblinFromSheet,
    makeMissedAttack,
    finishMissedAttack,
    POTION,
    CURE_WOUNDS,
    useHealingItemOn,
    closeItemUseWindows,
};
