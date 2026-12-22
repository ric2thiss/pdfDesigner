const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const page = await b.newPage({ viewport: { width: 1440, height: 950 } });
    const errors = [];
    page.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    await page.goto(process.env.FOLIO_URL || "http://localhost:5173/");
    page.setDefaultTimeout(6500);
    const btn = (name) =>
        page.getByRole("button", { name, exact: true }).first(),
      click = (name) => btn(name).click();
    const active = page.locator(".sheet"),
      selected = page.locator(".sheet .selected");
    const r = await active.boundingBox(),
      s = r.width / 720;
    async function drag(x, y, u, v) {
      await page.mouse.move(r.x + x * s, r.y + y * s);
      await page.mouse.down();
      await page.mouse.move(r.x + u * s, r.y + v * s, { steps: 9 });
      await page.mouse.up();
    }
    await drag(32, 38, 400, 95);
    assert.equal(await selected.count(), 2);
    const before = await selected.first().boundingBox();
    await drag(75, 66, 103, 78);
    const after = await selected.first().boundingBox();
    assert(Math.abs(after.x - before.x - 28 * s) < 2);
    await click("Group");
    await active.click({ position: { x: 16, y: 15 } });
    await active.locator(".object").first().click();
    assert.equal(await selected.count(), 2);
    await page.keyboard.press("Control+c");
    await click("Show all pages");
    assert.equal(await page.locator(".frame").count(), 3);
    await page
      .locator(".stage")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    await page.locator('[data-page="2"] .sheet').waitFor();
    await page.keyboard.press("Control+v");
    assert.equal(await selected.count(), 2);
    await click("Ungroup");
    await click("Single page");
    assert.equal(await page.locator(".frame").count(), 1);
    assert.equal(await page.locator(".frame").getAttribute("data-page"), "2");
    await click("Page 1");
    await click("Show all pages");
    await click("Page 2");
    await page.locator('[data-page="1"] .sheet').waitFor();
    await active.locator(".object").first().click();
    await active
      .locator(".object")
      .nth(1)
      .click({ modifiers: ["Shift"] });
    assert.equal(await selected.count(), 2);
    await page.keyboard.press("Control+g");
    await btn("Ungroup").waitFor();
    const saved = page.waitForEvent("download");
    await click("Save .folio");
    const file = await saved;
    const data = JSON.parse(
      require("node:fs").readFileSync(await file.path(), "utf8"),
    );
    assert(data.pages[1].items[0].group);
    assert.equal(data.pages[1].items[0].group, data.pages[1].items[1].group);
    assert.equal(data.pages[2].items.at(-1).group, undefined);
    const phone = await b.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 375, height: 812 },
    });
    phone.setDefaultTimeout(6000);
    await phone.goto(process.env.FOLIO_URL || "http://localhost:5173/");
    const tap = (name) =>
      phone.getByRole("button", { name, exact: true }).first().tap();
    await tap("Multi-select");
    const elements = phone.locator(".sheet .object");
    await elements.nth(0).tap();
    await elements.nth(1).tap();
    assert.equal(await phone.locator(".sheet .selected").count(), 2);
    await elements.nth(1).tap();
    assert.equal(await phone.locator(".sheet .selected").count(), 1);
    await elements.nth(1).tap();
    await tap("Group");
    await tap("Show all pages");
    assert.equal(await phone.locator(".frame").count(), 3);
    await tap("Single page");
    await phone
      .locator("input[type=file]")
      .first()
      .setInputFiles(
        await file
          .path()
          .then(async (path) => ({
            name: "saved.folio",
            mimeType: "application/json",
            buffer: require("node:fs").readFileSync(path),
          })),
      );
    await phone.locator(".sheet .object").first().tap();
    assert.equal(await phone.locator(".sheet .selected").count(), 2);
    assert.deepEqual(errors, []);
    console.log(
      "Marquee, multi-drag, selection, grouping, scroll, copy/paste, ungroup and single page passed",
    );
  } finally {
    await b.close();
  }
})();
