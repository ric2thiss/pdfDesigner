import * as pdf from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdf.GlobalWorkerOptions.workerSrc = worker;
export const uid = () => crypto.randomUUID();
export const blank = () => ({ w: 720, h: 1018, bg: "#ffffff", items: [] });
export const item = (kind, x, y, w, h, extra = {}) => ({
  id: uid(),
  kind,
  x,
  y,
  w,
  h,
  color: "#171717",
  ...extra,
});
export const txt = (text, y, size = 17, x = 60, w = 600, extra = {}) =>
  item("text", x, y, w, Math.ceil(size * 1.24 * text.split("\n").length), {
    text,
    size,
    font: "Inter",
    ...extra,
  });
const serif = "Times New Roman";
export function sample() {
  const line = (y) => item("rect", 60, y, 600, 1.3);
  const header = (n) => [
    item("mark", 60, 52, 41, 31),
    txt("Forma Studio", 54, 22, 111, 235, { bold: true, spacing: -1 }),
    txt("2026   /   0" + n, 60, 14, 500, 160, { align: "right" }),
    line(108),
  ];
  const footer = (n) => [
    line(939),
    txt("FORMA STUDIO", 957, 11, 60, 250, { spacing: 2, bold: true }),
    txt("0" + n, 954, 14, 600, 60, { align: "right" }),
  ];
  const title = (str, y, size = 57) =>
    txt(str, y, size, 60, 610, { font: serif, spacing: -2.4 });
  const pair = (x, label, value) => [
    txt(label, 797, 11, x, 180, { spacing: 1.6, bold: true }),
    txt(value, 827, 17, x, 201),
  ];
  const paragraph = (str, y) =>
    txt(str, y, 18, 60, 594, { h: 120, leading: 1.6 });
  return {
    name: "Project Proposal",
    pages: [
      {
        ...blank(),
        items: [
          ...header(1),
          title("Project Proposal", 149, 84),
          txt("Westbrook Residence", 260, 23, 62, 500, { color: "#484848" }),
          item("image", 60, 335, 600, 405, { src: "/studio.jpg" }),
          ...pair(60, "PREPARED FOR", "Olivia Bennett"),
          ...pair(290, "PREPARED BY", "Forma Studio"),
          ...pair(523, "DATE", "March 12, 2026"),
          ...footer(1),
        ],
      },
      {
        ...blank(),
        items: [
          ...header(2),
          title("Project Overview", 150),
          paragraph(
            "Westbrook Residence is a private home designed around the changing light of a garden courtyard. A quiet street façade gives way to open living spaces facing the trees.",
            254,
          ),
          item("image", 60, 387, 600, 291, { src: "/studio.jpg" }),
          title("Design approach", 721, 36),
          paragraph(
            "Natural stone, pale timber and exposed concrete form a restrained palette. Deep openings frame garden views while providing shade in summer.",
            790,
          ),
          ...footer(2),
        ],
      },
      {
        ...blank(),
        items: [
          ...header(3),
          title("Scope of Work", 150),
          ...[
            [
              "Concept design",
              "Site analysis, initial floor plans and a study of sunlight across the courtyard.",
            ],
            [
              "Design development",
              "Detailed plans, elevations and a coordinated selection of materials and finishes.",
            ],
            [
              "Construction documents",
              "Final drawings and specifications for contractor pricing and construction.",
            ],
          ].flatMap(([a, b], i) => [
            line(270 + i * 208),
            title("0" + (i + 1) + "     " + a, 304 + i * 208, 32),
            paragraph(b, 370 + i * 208),
          ]),
          ...footer(3),
        ],
      },
    ],
  };
}
export async function readPdf(file, progress) {
  const doc = await pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
  const pages = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      progress("Rebuilding page " + i + " of " + doc.numPages);
      const p = await doc.getPage(i),
        actual = p.getViewport({ scale: 1 }),
        v = p.getViewport({ scale: 720 / actual.width });
      const page = { ...blank(), h: v.height, pt: actual.width };
      const canvas = document.createElement("canvas"),
        ratio = Math.min(2.5, 4500 / v.height);
      canvas.width = Math.ceil(v.width * ratio);
      canvas.height = Math.ceil(v.height * ratio);
      const ctx = canvas.getContext("2d", { willReadFrequently: true }),
        ops = await p.getOperatorList(),
        content = await p.getTextContent();
      const textOps = new Set(
        [
          "showText",
          "showSpacedText",
          "nextLineShowText",
          "nextLineSetSpacingShowText",
        ].map((k) => pdf.OPS[k]),
      );
      const runs = [];
      let mode = 0,
        font = "",
        color = "#171717",
        opacity = 1,
        stack = [];
      for (let j = 0; j < ops.fnArray.length; j++) {
        const op = ops.fnArray[j],
          args = ops.argsArray[j];
        if (op === pdf.OPS.save) stack.push({ mode, font, color, opacity });
        if (op === pdf.OPS.restore && stack.length)
          ({ mode, font, color, opacity } = stack.pop());
        if (op === pdf.OPS.setTextRenderingMode) mode = args[0];
        if (op === pdf.OPS.setFont) font = args[0];
        if (op === pdf.OPS.setFillRGBColor && typeof args[0] === "string")
          color = args[0];
        if (op === pdf.OPS.setGState)
          for (const [key, val] of args[0]) if (key === "ca") opacity = val;
        if (textOps.has(op))
          runs.push({
            font,
            color,
            hidden: mode === 3 || opacity === 0,
            text: args[0]?.map?.((g) => g.unicode || "").join("") || "",
          });
      }
      const scan =
        !content.items.some((t) => t.str?.trim()) ||
        !runs.some((r) => !r.hidden);
      const imageOps = new Set([
        pdf.OPS.paintImageXObject,
        pdf.OPS.paintInlineImageXObject,
      ]);
      const images = ops.fnArray.flatMap((op, n) =>
        imageOps.has(op) ? [n] : [],
      );
      const separate = !scan && images.length > 0 && images.length <= 8;
      const render = async (filter) =>
        p.render({
          canvasContext: ctx,
          viewport: v,
          transform: [ratio, 0, 0, ratio, 0, 0],
          background: "rgba(0,0,0,0)",
          operationsFilter: filter,
        }).promise;
      await render(
        (j) =>
          scan ||
          (!textOps.has(ops.fnArray[j]) && (!separate || !images.includes(j))),
      );
      if (scan) {
        page.src = canvas.toDataURL();
        page.scan = true;
      } else {
        function capture() {
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let left = canvas.width,
            top = canvas.height,
            right = -1,
            bottom = -1;
          for (let n = 3; n < data.length; n += 4)
            if (data[n]) {
              const index = (n - 3) / 4,
                x = index % canvas.width,
                y = Math.floor(index / canvas.width);
              left = Math.min(left, x);
              top = Math.min(top, y);
              right = Math.max(right, x);
              bottom = Math.max(bottom, y);
            }
          if (right >= left) {
            const crop = document.createElement("canvas");
            crop.width = right - left + 1;
            crop.height = bottom - top + 1;
            crop.getContext("2d").drawImage(canvas, -left, -top);
            page.items.push(
              item(
                "image",
                left / ratio,
                top / ratio,
                crop.width / ratio,
                crop.height / ratio,
                { src: crop.toDataURL(), fit: "fill" },
              ),
            );
          }
        }
        capture();
        if (separate)
          for (const selected of images) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            await render((j) => {
              const op = ops.fnArray[j];
              if (imageOps.has(op)) return j === selected;
              return (
                !textOps.has(op) &&
                ![
                  pdf.OPS.constructPath,
                  pdf.OPS.shadingFill,
                  pdf.OPS.paintImageMaskXObject,
                ].includes(op)
              );
            });
            capture();
          }
        let cursor = 0;
        for (const a of content.items) {
          if (!a.str?.trim()) continue;
          const [xx, xy, , , x, y] = pdf.Util.transform(
            v.transform,
            a.transform,
          );
          const size = Math.hypot(xx, xy);
          if (!size) continue;
          const family = content.styles[a.fontName]?.fontFamily || "";
          const name = p.commonObjs.has(a.fontName)
            ? p.commonObjs.get(a.fontName).name || ""
            : "";
          let match = runs.findIndex(
            (r, j) =>
              j >= cursor &&
              r.font === a.fontName &&
              r.text.includes(a.str.trim()),
          );
          if (match >= 0) cursor = match + 1;
          const run = runs[match] || runs.find((r) => r.font === a.fontName);
          if (run?.hidden) continue;
          const angle = Math.atan2(xy, xx),
            width = a.width * v.scale;
          const font =
            /times|serif$/i.test(name) || family === "serif"
              ? "Times New Roman"
              : family === "monospace"
                ? "Courier New"
                : "Arial";
          const bold = /bold|black/i.test(name),
            italic = /italic|oblique/i.test(name);
          ctx.font =
            (bold ? "bold " : "") +
            (italic ? "italic " : "") +
            size +
            "px " +
            font;
          const spacing = Math.max(
            -size * 0.16,
            Math.min(
              size * 0.4,
              (width - ctx.measureText(a.str).width) / a.str.length,
            ),
          );
          const w = width + size * 0.35,
            h = size * 1.18;
          const dx = w / 2,
            dy = -size * 0.32;
          const el = txt(
            a.str,
            y + Math.sin(angle) * dx + Math.cos(angle) * dy - h / 2,
            size,
            x + Math.cos(angle) * dx - Math.sin(angle) * dy - dx,
            w,
            {
              font,
              bold,
              italic,
              spacing,
              h,
              angle: (angle * 180) / Math.PI,
              color: run?.color || "#171717",
              flow: true,
            },
          );
          const prev = page.items.at(-1);
          if (
            !el.angle &&
            prev?.flow &&
            !prev.angle &&
            prev.font === font &&
            prev.bold === bold &&
            prev.color === el.color &&
            Math.abs(prev.size - size) < 0.3 &&
            Math.abs(prev.x - el.x) < size &&
            el.y - prev.y - prev.h > -size * 0.3 &&
            el.y - prev.y - prev.h < size * 0.55 &&
            prev.text.length > 30
          ) {
            prev.text += " " + a.str;
            prev.w = Math.max(prev.w, w);
            prev.h = el.y + el.h - prev.y;
          } else page.items.push(el);
        }
      }
      pages.push(page);
      p.cleanup();
    }
  } finally {
    await doc.destroy();
  }
  return { name: file.name.replace(/\.pdf$/i, ""), pages };
}
export function stroke(pts, color, weight, smart) {
  let xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  let [a, b] = pts[0],
    [c, d] = pts.at(-1),
    dist = Math.hypot(c - a, d - b),
    path = pts;
  if (
    smart &&
    dist > 10 &&
    pts.every(
      ([u, v]) =>
        Math.abs((u - a) * (d - b) - (v - b) * (c - a)) / dist <
        Math.max(5, dist * 0.055),
    )
  ) {
    if (h < w * 0.09) b = d = y + h / 2;
    if (w < h * 0.09) a = c = x + w / 2;
    path = [
      [a, b],
      [c, d],
    ];
  } else if (smart && w > 18 && h > 18 && dist < Math.max(w, h) * 0.27) {
    let radii = pts.map(([u, v]) =>
      Math.hypot(((u - x) * 2) / w - 1, ((v - y) * 2) / h - 1),
    );
    let kind =
      radii.filter((r) => r > 1.13).length > pts.length * 0.18
        ? "rect"
        : "circle";
    if (kind === "circle" && Math.abs(w - h) < w * 0.18) h = w;
    return item(kind, x, y, w, h, { color, weight, outline: true });
  }
  return item("path", x - weight, y - weight, w + weight * 2, h + weight * 2, {
    color,
    weight,
    points: path.map(([u, v]) => [
      (u - x + weight) / (w + 2 * weight),
      (v - y + weight) / (h + 2 * weight),
    ]),
  });
}
