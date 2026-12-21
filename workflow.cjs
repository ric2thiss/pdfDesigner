const { chromium } = require("playwright"),
  { PDFDocument } = require("pdf-lib"),
  assert = require("node:assert/strict");
const base = process.env.FOLIO_URL || "http://localhost:5173/";
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    let page;
    async function open() {
      page = await browser.newPage({ viewport: { width: 1420, height: 880 } });
      page.on("pageerror", (e) => console.log(e.message));
      page.setDefaultTimeout(18000);
      await page.goto(base);
    }
    await open();
    const button = (name) =>
        page.getByRole("button", { name, exact: true }).first(),
      click = (name) => button(name).click();
    await click("File");
    await click("New document");
    await page.getByLabel("Paper format").selectOption("Letter");
    await click("Create document");
    await page
      .locator(".sheet")
      .dispatchEvent("wheel", {
        ctrlKey: true,
        deltaY: -100,
        clientX: 670,
        clientY: 330,
      });
    await button("95%").waitFor();
    await page
      .locator(".sheet")
      .dispatchEvent("wheel", {
        ctrlKey: true,
        deltaY: 100,
        clientX: 670,
        clientY: 330,
      });
    await button("85%").waitFor();
    await click("Text");
    await click("+ Add text box");
    await page.waitForTimeout(100);
    await page.keyboard.type("Fresh session test");
    const dl = page.waitForEvent("download");
    await page.keyboard.press("Control+s");
    const file = await dl;
    assert(file.suggestedFilename().endsWith(".folio"));
    const data = require("node:fs").readFileSync(await file.path());
    await open();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "session.folio",
        mimeType: "application/json",
        buffer: data,
      });
    await page
      .locator(".sheet .copy")
      .filter({ hasText: "Fresh session test" })
      .dblclick();
    await page.waitForTimeout(90);
    await page.keyboard.type("Edited again");
    await click("Templates");
    await click("Use this template");
    await click("Keep current content");
    assert.match(await page.locator(".sheet").innerText(), /Edited again/);
    assert.match(await page.locator(".sheet").innerText(), /Project Proposal/);
    assert.equal(await page.locator(".thumb").count(), 1);
    await click("Add page");
    await click("Templates");
    await click("Use this template");
    await click("Replace page content");
    await click("Print PDF");
    await page.locator("#print2").waitFor({ timeout: 60000 });
    const printed = await PDFDocument.load(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
    assert.equal(printed.getPageCount(), 2);
    assert(Math.abs(printed.getPage(0).getWidth() - 612) < 2);
    assert(Math.abs(printed.getPage(1).getHeight() - 792) < 2);
    await click("Close");
    console.log(
      "Zoom, Letter setup, save during edit, fresh session, both template modes and two-page printing passed",
    );
  } finally {
    await browser.close();
  }
})();
