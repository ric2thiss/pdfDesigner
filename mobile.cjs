const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(8000);
    await page.goto(process.env.FOLIO_URL || "http://localhost:5173/");
    const open = page.getByRole("button", {
      name: "Open PDF / .folio",
      exact: true,
    });
    await open.waitFor();
    for (const width of [
      320, 360, 375, 390, 430, 520, 521, 640, 651, 768, 820, 940, 1024,
    ]) {
      await page.setViewportSize({ width, height: 820 });
      const rect = await open.boundingBox();
      assert(
        rect &&
          rect.x >= 0 &&
          rect.x + rect.width <= width &&
          rect.height >= 36,
        "Open button clipped at " + width,
      );
      assert(
        await page
          .locator("header")
          .evaluate((h) => h.scrollWidth <= h.clientWidth),
        "Header overflow at " + width,
      );
    }
    await page.setViewportSize({ width: 375, height: 812 });
    async function upload(name, buffer, mimeType, text) {
      const picker = page.waitForEvent("filechooser");
      await open.tap();
      await (await picker).setFiles({ name, buffer, mimeType });
      await page.locator(".sheet").getByText(text).waitFor();
      assert.equal(await page.locator("aside").count(), 0);
    }
    const pdf = await PDFDocument.create();
    pdf.addPage().drawText("Mobile PDF test", { x: 80, y: 520 });
    await upload(
      "phone.pdf",
      Buffer.from(await pdf.save()),
      "application/pdf",
      "Mobile PDF test",
    );
    const folio = {
      name: "Mobile",
      pages: [
        {
          w: 720,
          h: 1018,
          bg: "#ffffff",
          items: [
            {
              kind: "text",
              id: "t",
              x: 40,
              y: 100,
              w: 350,
              h: 40,
              text: "Mobile project test",
              font: "Arial",
              color: "#111111",
              size: 20,
            },
          ],
        },
      ],
    };
    await upload(
      "phone.folio",
      Buffer.from(JSON.stringify(folio)),
      "application/octet-stream",
      "Mobile project test",
    );
    console.log("Mobile header and touch opening of PDF and Folio passed");
  } finally {
    await browser.close();
  }
})();
