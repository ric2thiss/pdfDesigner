import React, { useState } from "react";
import { txt, item, uid } from "./model";
export const papers = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  "Long bond": [612, 936],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Executive: [522, 756],
};
export function paperPage(page, [pt, height]) {
  const s =
    (Math.min(
      pt / (page.pt || 595.28),
      height / (((page.pt || 595.28) * page.h) / page.w),
    ) *
      (page.pt || 595.28)) /
    pt;
  const h = (720 * height) / pt;
  const items = page.items.map((a) => ({
    ...a,
    x: (720 - page.w * s) / 2 + a.x * s,
    y: (h - page.h * s) / 2 + a.y * s,
    w: a.w * s,
    h: a.h * s,
    size: a.size * s || undefined,
    spacing: a.spacing * s || 0,
    weight: a.weight * s || undefined,
  }));
  if (page.src && page.scan) {
    items.unshift(
      item(
        "image",
        (720 - page.w * s) / 2,
        (h - page.h * s) / 2,
        page.w * s,
        page.h * s,
        { src: page.src, fit: "fill" },
      ),
    );
    return { ...page, h, pt, items, src: null, scan: false };
  }
  return { ...page, h, pt, items };
}
export function Paper({ apply, p, creating = false }) {
  const current = creating
    ? [595.28, 841.89]
    : [p.pt || 595.28, ((p.pt || 595.28) * p.h) / p.w];
  const sorted = [...current].sort((a, b) => a - b);
  const [key, choose] = useState(
    () =>
      Object.keys(papers).find((k) =>
        papers[k].every((v, i) => Math.abs(v - sorted[i]) < 1),
      ) || "Custom",
  );
  const [wide, flip] = useState(current[0] > current[1]);
  const [unit, units] = useState("in");
  const factors = { in: 72, mm: 72 / 25.4, cm: 72 / 2.54 };
  const [dims, setDims] = useState(() =>
    sorted.map((v) => +(v / 72).toFixed(3)),
  );
  const [w, h] = papers[key] || dims.map((v) => v * factors[unit]);
  const invalid =
    Math.min(w, h) < 72 || Math.max(w, h) > 2592 || Math.max(w / h, h / w) > 5;
  return (
    <>
      {!creating && (
        <p>
          Current page · {((p.pt || 595.28) / 72).toFixed(2)} ×{" "}
          {(((p.pt || 595.28) * p.h) / p.w / 72).toFixed(2)} in
        </p>
      )}
      <select
        aria-label="Paper format"
        value={key}
        onChange={(e) => choose(e.target.value)}
      >
        {Object.keys(papers).map((k) => (
          <option key={k}>{k}</option>
        ))}
        <option value="Custom">Custom</option>
      </select>
      {key === "Custom" && (
        <>
          <div className="row dimensions">
            {["Width", "Height"].map((label, i) => {
              const j = wide ? 1 - i : i;
              return (
                <label key={label}>
                  {label}
                  <input
                    type="number"
                    aria-label={label}
                    value={dims[j]}
                    step="any"
                    min="0"
                    onChange={(e) =>
                      setDims(
                        dims.map((v, k) => (k === j ? e.target.value : v)),
                      )
                    }
                  />
                </label>
              );
            })}
            <label>
              Unit
              <select
                value={unit}
                onChange={(e) => {
                  const next = e.target.value;
                  setDims(
                    dims.map(
                      (v) => +((v * factors[unit]) / factors[next]).toFixed(3),
                    ),
                  );
                  units(next);
                }}
              >
                {Object.keys(factors).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          {invalid && (
            <p>
              Each side must be 1–36 inches and the longest side at most five
              times the shortest.
            </p>
          )}
        </>
      )}
      <label>
        <input
          type="checkbox"
          checked={wide}
          onChange={(e) => flip(e.target.checked)}
        />{" "}
        {key === "Custom" ? "Swap width and height" : "Landscape"}
      </label>
      <p>
        {((wide ? h : w) / 72).toFixed(2)} × {((wide ? w : h) / 72).toFixed(2)}{" "}
        in {!creating && "· Content is scaled to fit."}
      </p>
      <button
        className="primary"
        disabled={invalid}
        onClick={() => apply(wide ? [h, w] : [w, h], false)}
      >
        {creating ? "Create document" : "This page only"}
      </button>
      {!creating && (
        <button
          className="border"
          disabled={invalid}
          onClick={() => apply(wide ? [h, w] : [w, h], true)}
        >
          All pages
        </button>
      )}
    </>
  );
}
export function bands(p, t, n) {
  const clean = p.items.filter((a) => !a.band);
  if (!t) return { ...p, items: clean };
  const rows = [];
  for (const [i, v] of t.lines.entries()) {
    if (!v.trim()) continue;
    const header = i < 2,
      level = i % 2;
    const y = header ? 24 + level * 24 : p.h - 63 + level * 24;
    rows.push(
      txt(v.replaceAll("{page}", String(n)), y, level ? 13 : 16, 42, p.w - 84, {
        band: true,
        pattern: v,
        bold: !level,
        align: t.align,
      }),
    );
  }
  if (t.rule)
    for (const y of [80, p.h - 80])
      rows.push(item("rect", 42, y, p.w - 84, 1, { band: true }));
  return { ...p, items: clean.concat(rows) };
}
export function Stationery({ saved, store, apply }) {
  const [t, set] = useState(
    saved[0] || {
      id: "",
      name: "Letterhead",
      lines: ["Company name", "Department", "", "Page {page}"],
      rule: true,
      align: "center",
    },
  );
  return (
    <>
      <select
        aria-label="Saved letterheads"
        value={t.id}
        onChange={(e) =>
          set(
            saved.find((a) => a.id === e.target.value) || {
              ...t,
              id: "",
              name: "",
              lines: ["", "", "", ""],
            },
          )
        }
      >
        <option value="">New template</option>
        {saved.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <input
        aria-label="Template name"
        placeholder="Template name"
        value={t.name}
        onChange={(e) => set({ ...t, name: e.target.value })}
      />
      {["Header 1", "Header 2", "Footer 1", "Footer 2"].map((label, i) => (
        <input
          key={label}
          aria-label={label}
          placeholder={label}
          value={t.lines[i]}
          onChange={(e) =>
            set({
              ...t,
              lines: t.lines.map((v, j) => (j === i ? e.target.value : v)),
            })
          }
        />
      ))}
      <p>
        Leave unused levels blank. Use {"{page}"} for a page number. Rows are
        editable after insertion.
      </p>
      <div className="row">
        <select
          aria-label="Row alignment"
          value={t.align}
          onChange={(e) => set({ ...t, align: e.target.value })}
        >
          {["left", "center", "right"].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={t.rule}
            onChange={(e) => set({ ...t, rule: e.target.checked })}
          />{" "}
          Divider lines
        </label>
      </div>
      <button
        className="border"
        disabled={!t.name.trim()}
        onClick={() => {
          const v = { ...t, id: t.id || uid() };
          if (store([v, ...saved.filter((a) => a.id !== t.id)])) set(v);
        }}
      >
        {t.id ? "Update template" : "Save template"}
      </button>
      <div className="row">
        <button className="primary" onClick={() => apply(t, false)}>
          This page only
        </button>
        <button className="primary" onClick={() => apply(t, true)}>
          All pages
        </button>
      </div>
      <button onClick={() => apply(null, false)}>Remove from this page</button>
    </>
  );
}
export function measure(a, d, p, z) {
  const near = (x, w, dim) =>
    Math.abs(x + w / 2 - dim / 2) < 6 / z ? (dim - w) / 2 : x;
  const x = near(d.x, a.w, p.w),
    y = near(d.y, a.h, p.h);
  const unit = (p.pt || 595.28) / 72 / p.w;
  return {
    x,
    y,
    cx: Math.abs(x + a.w / 2 - p.w / 2) < 0.01,
    cy: Math.abs(y + a.h / 2 - p.h / 2) < 0.01,
    label:
      "Left " +
      (x * unit).toFixed(2) +
      "″   Top " +
      (y * unit).toFixed(2) +
      "″   Right " +
      ((p.w - a.w - x) * unit).toFixed(2) +
      "″   Bottom " +
      ((p.h - a.h - y) * unit).toFixed(2) +
      "″",
  };
}
// Optional continuous editing for letters and other single-column documents.
export function Writer({ doc, apply }) {
  const [text, write] = useState(() =>
    doc.pages
      .map((p) =>
        p.items
          .filter((a) => a.kind === "text" && !a.band)
          .sort((a, b) => (Math.abs(a.y - b.y) < 4 ? a.x - b.x : a.y - b.y))
          .map((a) => a.text)
          .join("\n"),
      )
      .join("\n"),
  );
  const [size, setSize] = useState(16);
  const [font, setFont] = useState("Arial");
  function paginate() {
    const p = doc.pages[0],
      ctx = document.createElement("canvas").getContext("2d");
    ctx.font = size + "px " + font;
    const margin = Math.min(96, p.h * 0.18),
      width = p.w - 128,
      step = size * 1.45;
    let pages = [],
      y = margin;
    function append() {
      const items = p.items
        .filter((a) => a.band)
        .map((a) => ({
          ...a,
          id: uid(),
          text:
            a.pattern?.replaceAll("{page}", String(pages.length + 1)) || a.text,
        }));
      pages.push({ w: p.w, h: p.h, bg: "#ffffff", pt: p.pt, items });
      y = margin;
    }
    append();
    for (let para of text.split("\n")) {
      let lines = [],
        line = "";
      for (let word of para.split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (ctx.measureText(next).width < width - 4) line = next;
        else {
          if (line) lines.push(line);
          line = "";
          for (const ch of word) {
            if (ctx.measureText(line + ch).width >= width - 4) {
              lines.push(line);
              line = "";
            }
            line += ch;
          }
        }
      }
      lines.push(line);
      while (lines.length) {
        if (y + step > p.h - margin && y > margin) append();
        const group = lines.splice(
          0,
          Math.max(1, Math.floor((p.h - margin - y) / step)),
        );
        const h = step * group.length;
        if (group.join("").trim())
          pages.at(-1).items.push(
            txt(group.join(" "), y, size, 64, width, {
              h,
              font,
              flow: true,
              leading: 1.45,
            }),
          );
        y += h;
      }
      y += step * 0.35;
    }
    apply(pages);
  }
  return (
    <>
      <div className="row">
        <select
          aria-label="Writing font"
          value={font}
          onChange={(e) => setFont(e.target.value)}
        >
          {["Arial", "Times New Roman", "Inter", "Georgia", "Courier New"].map(
            (f) => (
              <option key={f}>{f}</option>
            ),
          )}
        </select>
        <select
          aria-label="Writing size"
          value={size}
          onChange={(e) => setSize(+e.target.value)}
        >
          {[12, 14, 16, 18, 20, 24, 28].map((v) => (
            <option key={v} value={v}>
              {v} px
            </option>
          ))}
        </select>
      </div>
      <textarea
        aria-label="Document text"
        value={text}
        onChange={(e) => write(e.target.value)}
        style={{ fontFamily: font, fontSize: size }}
      />
      <p>
        Reflow replaces all pages with a single-column document using the first
        page’s paper size and header and footer template. Images, columns and
        custom formatting are removed. Undo restores the previous design.
      </p>
      <button className="primary" onClick={paginate}>
        Reflow across pages
      </button>
    </>
  );
}
