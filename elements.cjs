const { chromium } = require("playwright"),
  { PDFDocument } = require("pdf-lib"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 920 },
      colorScheme: "light",
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto(process.env.FOLIO_URL || "http://localhost:5173/");
    await click("File");
    await click("New document");
    await page.getByLabel("Paper format").selectOption("Custom");
    await page.locator(".dimensions select").selectOption("mm");
    await page.getByLabel("Width", { exact: true }).fill("152.4");
    await page.getByLabel("Height", { exact: true }).fill("228.6");
    await click("Create document");
    await click("Elements");
    await click("Star");
    await page.keyboard.press("Control+c");
    await click("Pages");
    for (let i = 0; i < 4; i++) await click("Add page");
    const sheet = page.locator(".sheet");
    await sheet.click({ position: { x: 180, y: 150 } });
    await page.keyboard.press("Control+v");
    const pasted = await sheet.locator("polygon").boundingBox(),
      bounds = await sheet.boundingBox();
    assert(Math.abs(pasted.x + pasted.width / 2 - bounds.x - 180) < 2);
    assert(Math.abs(pasted.y + pasted.height / 2 - bounds.y - 150) < 2);
    await page.keyboard.press("Control+x");
    assert.equal(await sheet.locator("polygon").count(), 0);
    await click("Paste element");
    await click("Page 1");
    assert.equal(await sheet.locator("polygon").count(), 1);
    await click("Page 5");
    await click("Elements");
    await click("+ Custom shape");
    const maker = page.locator(".maker");
    for (const [x, y] of [
      [20, 20],
      [180, 65],
      [130, 90],
      [90, 190],
    ])
      await maker.click({ position: { x, y } });
    await click("Add shape");
    assert.equal(await sheet.locator("polygon").count(), 2);
    await click("Settings");
    await click("Dark");
    await click("Close");
    await page.locator(".app.dark").waitFor();
    assert.equal(
      await sheet.evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)",
    );
    const dl = page.waitForEvent("download", { timeout: 30000 });
    await click("Export PDF");
    const doc = await PDFDocument.load(
      require("node:fs").readFileSync(await (await dl).path()),
    );
    assert.equal(doc.getPageCount(), 5);
    assert(Math.abs(doc.getPage(4).getWidth() - 432) < 0.05);
    assert(Math.abs(doc.getPage(4).getHeight() - 648) < 0.05);
    await page.reload();
    await page.locator(".app.dark").waitFor();
    await click("Settings");
    await click("Light");
    await page.locator(".app:not(.dark)").waitFor();
    await click("Default");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator(".app.dark").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Cross-page copy, cut, paste, custom polygon, custom PDF size and appearance passed",
    );
  } finally {
    await browser.close();
  }
})();
