const base = process.env.FOLIO_URL || "http://localhost:5173/";
const fs = require("node:fs"),
  path = require("node:path");
const temp = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "folio-test-"),
);
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const page = await b.newPage({ viewport: { width: 1360, height: 870 } });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => console.log(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
    await page.goto(base);
    await page.waitForTimeout(1500);
    const click = (s) =>
      page.getByRole("button", { name: s, exact: true }).first().click();
    await page.locator(".sheet .copy").nth(2).dblclick();
    await page.waitForTimeout(100);
    await page.keyboard.type("Edited title");
    await page.mouse.click(400, 350);

    await click("Seal");
    await click("Add seal");
    let dl = page.waitForEvent("download", { timeout: 18000 });
    await click("Export PDF");
    await (await dl).saveAs(path.join(temp, "test.pdf"));
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(path.join(temp, "test.pdf"));
    await page.waitForTimeout(1100);
    const assert = require("node:assert/strict");
    const title = page
      .locator(".sheet .copy")
      .filter({ hasText: "Edited title" });
    await title.dblclick();
    await page.waitForTimeout(60);
    await page.keyboard.type("Replacement");
    await page.mouse.click(395, 350);
    assert(
      (await page.locator(".sheet .copy").allTextContents()).includes(
        "Replacement",
      ),
    );
    await click("Templates");
    await click("Save current page");
    await click("Save template");
    await click("Pages");
    await click("Add page");
    assert(
      (await page.locator(".sheet .copy").allTextContents()).includes(
        "Replacement",
      ),
    );
    await click("Draw");
    const rect = await page.locator(".sheet").boundingBox();
    await page.mouse.move(rect.x + 30, rect.y + 100);
    await page.mouse.down();
    await page.mouse.move(rect.x + 440, rect.y + 103, { steps: 16 });
    await page.mouse.up();
    assert.equal(await page.locator(".sheet polyline").count(), 1);
    await click("Finish drawing");
    await click("Images");
    await page
      .locator("input[type=file]")
      .last()
      .setInputFiles("public/studio.jpg");
    await page.waitForSelector(".sheet .object img");
    await click("File");
    dl = page.waitForEvent("download");
    await click("Save editable project (.folio)");
    await (await dl).saveAs(path.join(temp, "test.folio"));
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(path.join(temp, "test.folio"));
    await page.waitForSelector(".thumb:nth-child(4)");
    await click("Page 2");
    await page.waitForSelector(".sheet .object img");
    console.log("Passed");
  } finally {
    await b.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
})();
