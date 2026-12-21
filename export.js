// Measure wrapped lines in the browser, then write actual PDF text operators.
export async function writePage(out, model, host, paint, fonts) {
  const {
    rgb,
    StandardFonts,
    pushGraphicsState,
    popGraphicsState,
    scale,
    translate,
  } = await import("pdf-lib");
  const { toCanvas } = await import("html-to-image");
  const width = model.pt || 595.28,
    k = width / model.w,
    height = model.h * k,
    target = out.addPage([width, height]);
  const color = (s) =>
    rgb(...[1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255));
  target.drawRectangle({ width, height, color: color(model.bg) });
  const visible = model.items.filter((a) => !a.original);
  paint(model);
  await document.fonts.ready;
  const origin = host.firstChild.getBoundingClientRect();
  const nodes = [...host.firstChild.firstChild.children].slice(-visible.length);
  const layers = [];
  for (const [i, a] of visible.entries()) {
    let native = false;
    if (a.kind === "text" && !a.angle && a.text.trim()) {
      const family =
        a.font === "Times New Roman" || a.font === "Georgia"
          ? "Times"
          : a.font === "Courier New"
            ? "Courier"
            : "Helvetica";
      const name =
        family +
        (a.bold ? "Bold" : "") +
        (a.italic
          ? family === "Times"
            ? "Italic"
            : "Oblique"
          : family === "Times" && !a.bold
            ? "Roman"
            : "");
      if (!fonts.has(name))
        fonts.set(name, await out.embedFont(StandardFonts[name]));
      const font = fonts.get(name);
      try {
        font.encodeText(a.text.replace(/[\r\n]/g, ""));
        native = true;
      } catch {}
      if (native) {
        const node = nodes[i].querySelector(".copy").firstChild,
          range = document.createRange(),
          lines = [];
        let start = 0,
          rect,
          end;
        const flush = (j) => {
          if (rect && a.text.slice(start, j).trim())
            lines.push({
              text: a.text.slice(start, j),
              x: rect.left - origin.left,
              y: rect.top - origin.top + a.size * 0.87,
              w: end - rect.left,
            });
        };
        for (let j = 0; j < a.text.length; j++) {
          range.setStart(node, j);
          range.setEnd(node, j + 1);
          const r = range.getBoundingClientRect();
          if (!rect || Math.abs(r.top - rect.top) > 2 || a.text[j] === "\n") {
            flush(j);
            start = j;
            rect = r;
            if (a.text[j] === "\n") {
              rect = null;
              start++;
            }
          }
          end = r.right;
        }
        flush(a.text.length);
        layers.push({ lines, font, a });
      }
    }
    if (!native) {
      if (!layers.at(-1)?.graphics) layers.push({ graphics: [] });
      layers.at(-1).graphics.push(a);
    }
  }
  if (model.src) layers.unshift({ graphics: [], base: true });
  for (const layer of layers) {
    if (layer.graphics) {
      paint({
        ...model,
        items: layer.graphics,
        bg: "transparent",
        src: layer.base ? model.src : null,
        masks: layer.base ? model.masks : null,
      });
      await Promise.all(
        [...host.querySelectorAll("img")].map((a) => a.decode()),
      );
      const canvas = await toCanvas(host.firstChild, {
        pixelRatio: Math.min(2.5, 5000 / model.h),
        preferredFontFormat: "woff2",
      });
      target.drawImage(await out.embedPng(canvas.toDataURL()), {
        x: 0,
        y: 0,
        width,
        height,
      });
    } else {
      const { a, font, lines } = layer;
      for (let { x, y, w, text } of lines) {
        const unit = font.widthOfTextAtSize(text, a.size);
        target.pushOperators(
          pushGraphicsState(),
          translate(k * x, height - y * k),
          scale(w / unit || 1, 1),
        );
        target.drawText(text, {
          x: 0,
          y: 0,
          font,
          size: a.size * k,
          color: color(a.color),
          opacity: a.opacity ?? 1,
        });
        if (a.underline)
          target.drawLine({
            start: { x: 0, y: -k * a.size * 0.1 },
            end: { x: k * unit, y: -k * a.size * 0.1 },
            thickness: k * a.size * 0.05,
            color: color(a.color),
          });
        target.pushOperators(popGraphicsState());
      }
    }
  }
}
