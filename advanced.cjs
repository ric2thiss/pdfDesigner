const base = process.env.FOLIO_URL || "http://localhost:5173/";
const { chromium } = require("playwright"),
  { PDFDocument } = require("pdf-lib"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 840 },
    });
    const remote = [];
    page.on("request", (r) => {
      if (
        !r.url().startsWith(base) &&
        !r.url().startsWith("data:") &&
        !r.url().startsWith("blob:")
      )
        remote.push(r.url().slice(0, 120));
    });
    page.on("pageerror", (e) => console.error(e));
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(0, 200));
    });
    page.setDefaultTimeout(14000);
    const btn = (name) =>
        page.getByRole("button", { name, exact: true }).first(),
      click = (name) => btn(name).click();
    await page.goto(base);
    await click("Layout");
    await click("Paper size");
    await page.locator("article select").selectOption("Legal");
    await click("This page only");
    assert.equal(
      await page.locator(".sheet").evaluate((a) => a.offsetHeight),
      1186,
    );
    await click("Headers & footers");
    await page.getByLabel("Header 2").fill("Test second row");
    await page.getByLabel("Footer 1").fill("Foot first");
    await click("Save template");
    await click("All pages");
    await click("Next page");
    assert.match(await page.locator(".sheet").innerText(), /Test second row/);
    await page.keyboard.press("Control+=");
    await btn("95%").waitFor();
    await click("Toggle grid");
    await page.locator(".guides").waitFor();
    console.log("Layout passed");
    await click("Images");
    await page
      .locator("input[type=file]")
      .last()
      .setInputFiles("public/studio.jpg");
    await click("Remove background");
    await page.locator("article").waitFor({ state: "hidden", timeout: 40000 });
    const alpha = await page
      .locator(".sheet .selected img")
      .evaluate(async (img) => {
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 100;
        let ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, 100, 100);
        return ctx
          .getImageData(0, 0, 100, 100)
          .data.filter((v, i) => i % 4 === 3 && v < 100).length;
      });
    assert(alpha > 5);
    console.log("Cutout passed", alpha);
    const src = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1400;
      c.height = 1700;
      let g = c.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "black";
      g.font = "52px Arial";
      g.fillText("The quick brown fox jumps over the lazy dog.", 70, 200);
      g.fillText("Testing local document recognition.", 70, 300);
      return c.toDataURL();
    });
    const pdf = await PDFDocument.create(),
      pg = pdf.addPage([700, 850]);
    pg.drawImage(await pdf.embedPng(src), {
      x: 0,
      y: 0,
      width: 700,
      height: 850,
    });
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "scan.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      });
    await click("Convert this page");
    await page.locator(".sheet .copy").first().waitFor({ timeout: 40000 });
    assert.match(await page.locator(".sheet").innerText(), /quick brown fox/);
    assert.equal(await page.locator(".sheet img").count(), 0);
    console.log("OCR passed");
    await click("Email PDF");
    await btn("Download PDF & open email").waitFor();
    await click("Close");
    await click("Text");
    await click("Edit full document");
    await page
      .getByLabel("Document text")
      .fill(
        "This is a paragraph with considerable length to test reflow.\n".repeat(
          110,
        ),
      );
    await click("Reflow across pages");
    assert((await page.locator(".thumb").count()) > 2);
    const native = await PDFDocument.create();
    const first = native.addPage([612, 792]);
    first.drawText("Remove this sentence", { x: 70, y: 720, size: 23 });
    first.drawRectangle({ x: 60, y: 20, width: 110, height: 25 });
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "native.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await native.save()),
      });
    await page
      .locator(".sheet .copy")
      .filter({ hasText: "Remove this sentence" })
      .click();
    await page.keyboard.press("Delete");
    assert.equal(await page.locator(".sheet .copy").count(), 0);
    const bounds = await page
      .locator(".sheet .object img")
      .evaluate((img) => img.getBoundingClientRect().height);
    assert(bounds < 60, "Original text remained in graphics");
    console.log("Reflow and native PDF deletion passed");
    assert.deepEqual(remote, []);
    console.log("Email prep and local processing passed");
  } finally {
    await browser.close();
  }
})();
