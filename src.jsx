import {
  boundsOf,
  members,
  offsetWithin,
  cloneItems,
  pasteItems,
} from "./selection";
import { Polygon, ShapeMaker, ShapePicker } from "./shapes";
import PrintPreview from "./print";
import { writePage } from "./export";
import { recognize, cutout } from "./vision";
import { Writer, Paper, Stationery, bands, paperPage, measure } from "./layout";
import React, { useState as state, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Rnd } from "react-rnd";
import * as I from "lucide-react";
import { sample, blank, uid, item, txt, readPdf, stroke } from "./model";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./style.css";

const tools = {
  Pages: I.Files,
  Templates: I.LayoutTemplate,
  Layout: I.PanelsTopLeft,
  Text: I.Type,
  Elements: I.Shapes,
  Images: I.Image,
  Draw: I.Pencil,
  Seal: I.Stamp,
  Layers: I.Layers,
};
const box = ({ x, y, w, h }) => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
});
function B({ icon: Icon, label, children, active, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={active ? "active" : ""}
      {...props}
    >
      {Icon && <Icon size={18} strokeWidth={1.8} />}
      {children}
    </button>
  );
}
function Art({ o, edit, commit, finish }) {
  const { kind, color, weight = 3, w, h } = o;
  if (kind === "polygon") return <Polygon {...o} />;
  if (kind === "image")
    return (
      <img
        src={o.src}
        draggable={false}
        style={{ width: "100%", height: "100%", objectFit: o.fit || "cover" }}
      />
    );
  if (kind === "mark")
    return (
      <svg viewBox="0 0 44 32" width="100%" height="100%">
        {[0, 10, 20].map((x) => (
          <path key={x} fill={color} d={"M" + x + " 32l16 -32h8l-16 32z"} />
        ))}
      </svg>
    );
  if (kind === "seal")
    return (
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 200 200"
        fill={color}
        textAnchor="middle"
        fontFamily="Times New Roman"
        fontWeight="bold"
      >
        <defs>
          <path id={"ring" + o.id} d="M22 100a78 78 0 1 1 156 0" />
          <path id={"low" + o.id} d="M10 100a90 90 0 0 0 180 0" />
        </defs>
        {[97, 92, 70, 66].map((r) => (
          <circle
            key={r}
            cx="100"
            cy="100"
            r={r}
            stroke={color}
            fill="none"
            strokeWidth={r === 97 ? 4 : 1.5}
          />
        ))}
        <g
          fontSize={Math.min(15, 270 / Math.max(o.top.length, o.bottom.length))}
          letterSpacing="1"
        >
          <text>
            <textPath href={"#ring" + o.id} startOffset="50%">
              {o.top}
            </textPath>
          </text>
          <text>
            <textPath href={"#low" + o.id} startOffset="50%">
              {o.bottom}
            </textPath>
          </text>
        </g>
        <text x="100" y="109" fontSize={Math.min(32, 160 / o.center.length)}>
          {o.center}
        </text>
        <text x="100" y="72">
          ★
        </text>
        <text x="100" y="141">
          ★
        </text>
      </svg>
    );
  if (kind === "path")
    return (
      <svg width="100%" height="100%">
        <polyline
          points={o.points.map(([u, v]) => u * w + "," + v * h).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={weight}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  if (kind === "text")
    return (
      <div
        className="copy"
        style={{
          fontSize: o.size,
          fontFamily: o.font,
          fontWeight: o.bold ? 700 : 400,
          fontStyle: o.italic ? "italic" : "normal",
          textDecoration: o.underline ? "underline" : "",
          textAlign: o.align,
          color,
          lineHeight: o.leading || 1.18,
          letterSpacing: o.spacing,
          opacity: o.original && !edit ? 0 : 1,
          whiteSpace: o.original ? "pre" : "pre-wrap",
        }}
        key={edit ? "edit" : "show"}
        contentEditable={edit ? "plaintext-only" : false}
        suppressContentEditableWarning
        ref={(el) => {
          if (edit && el && document.activeElement !== el) {
            el.focus();
            let s = window.getSelection();
            s.selectAllChildren(el);
            setTimeout(() => {
              if (document.activeElement === el) s.selectAllChildren(el);
            }, 0);
          }
        }}
        onBlur={(e) => {
          if (edit) {
            if (e.target.innerText !== o.text)
              commit({
                text: e.target.innerText,
                h: Math.max(o.h, e.target.scrollHeight),
              });
            finish();
          }
        }}
      >
        {o.text}
      </div>
    );
  return (
    <div
      style={{
        height: "100%",
        background: o.outline ? "transparent" : color,
        border: o.outline ? weight + "px solid " + color : "",
        borderRadius: kind === "circle" ? "50%" : 0,
      }}
    />
  );
}
function Back({ p }) {
  return (
    <>
      {p.src && (
        <img
          src={p.src}
          style={{
            width: "100%",
            height: "100%",
            position: "absolute",
            inset: 0,
          }}
        />
      )}
      {p.masks?.map((m, i) => (
        <div key={i} style={{ ...box(m), background: m.bg }} />
      ))}
    </>
  );
}
function Flat({ p, width }) {
  return (
    <div style={{ width, height: (width * p.h) / p.w, overflow: "hidden" }}>
      <div
        style={{
          position: "relative",
          background: p.bg,
          width: p.w,
          height: p.h,
          transform: "scale(" + width / p.w + ")",
          transformOrigin: "top left",
        }}
      >
        <Back p={p} />
        {p.items
          .filter((o) => !o.original)
          .map((o) => (
            <div
              key={o.id}
              data-element={o.id}
              style={{
                ...box(o),
                opacity: o.opacity,
                transform: "rotate(" + (o.angle || 0) + "deg)",
              }}
            >
              <Art o={o} />
            </div>
          ))}
      </div>
    </div>
  );
}
const InactivePage = React.memo(Flat);
function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const cached = (key, d) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? d;
  } catch {
    return d;
  }
};
function App() {
  const [clipboard, copyTo] = state(null),
    destination = useRef(null);
  const [appearance, setAppearance] = state(() =>
    cached("appearance", "Default"),
  );
  const [systemDark, system] = state(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => system(m.matches);
    m.addEventListener("change", sync);
    return () => m.removeEventListener("change", sync);
  }, []);
  const dark =
    appearance === "Dark" || (appearance === "Default" && systemDark);
  const [template, chooseTemplate] = state(null);
  const action = useRef();
  action.current = { project, print: () => exportPdf("print") };

  const [grid, showGrid] = state(false),
    [guide, guiding] = state(null),
    [rows, saveRows] = state(() => cached("rows", [])),
    [email, attach] = state(null);
  const [doc, set] = state(sample),
    [idx, index] = state(0),
    [ids, choose] = state([]),
    [allPages, continuous] = state(false),
    [multiMode, toggleMulti] = state(false),
    [marquee, highlight] = state(null),
    [delta, translate] = state(null),
    [tab, panel] = state(() => (window.innerWidth <= 760 ? "" : "Pages")),
    [mode, tool] = state("Select"),
    [edit, editing] = state(null),
    [dialog, modal] = state(""),
    [menu, more] = state(-1),
    [zoom, scale] = state(null),
    [area, resize] = state(900),
    [past, history] = state([]),
    [next, future] = state([]),
    [busy, wait] = state(""),
    [theme, accent] = state(() => cached("theme", "#181818")),
    [smart, snap] = state(() => cached("smart", true)),
    [color, ink] = state("#161616"),
    [weight, pen] = state(3),
    [templates, library] = state(() => cached("templates", [])),
    [def, defaultId] = state(() => cached("default", "")),
    [draft, draw] = state(null),
    [seal, stamp] = state({
      top: "FORMA STUDIO",
      center: "FS",
      bottom: "DOCUMENT SEAL",
    }),
    [notice, msg] = state("");
  const stage = useRef(),
    sheet = useRef(),
    input = useRef(),
    photo = useRef(),
    gesture = useRef(),
    timer = useRef();
  const jump = useRef(false),
    interaction = useRef(false);
  const select = (id) => choose(id ? [id] : []);
  const p = doc.pages[idx],
    selected = p.items.filter((a) => ids.includes(a.id)),
    multi = selected.length > 1,
    selectionBox = boundsOf(selected),
    grouped =
      multi &&
      selected[0].group &&
      selected.every((a) => a.group === selected[0].group),
    id = selected.length === 1 ? selected[0].id : null,
    o = p.items.find((a) => a.id === id),
    z = zoom ?? Math.min(0.85, (area - 60) / p.w),
    isText = o?.kind === "text",
    custom =
      templates.find((t) => t.id === def) ||
      (def.startsWith("preset")
        ? { page: sample().pages[+def.slice(-1)] }
        : null);
  const tell = (s) => {
    msg(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => msg(""), 3500);
  };
  const remember = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      tell("Browser storage full. Save a project file instead.");
      return false;
    }
  };
  useEffect(() => {
    let r = new ResizeObserver(() => resize(stage.current.clientWidth));
    r.observe(stage.current);
    return () => r.disconnect();
  }, []);
  useEffect(() => {
    if (!allPages) stage.current.scrollTop = 0;
    else if (jump.current) {
      const el = stage.current,
        frame = sheet.current.closest(".frame");
      el.scrollTop +=
        frame.getBoundingClientRect().top - el.getBoundingClientRect().top - 24;
    }
    jump.current = false;
    document
      .querySelector(".thumb.chosen")
      ?.scrollIntoView({ block: "nearest" });
  }, [idx, allPages, doc.pages.length]);
  function followScroll() {
    if (!allPages || gesture.current || interaction.current || edit) return;
    const el = stage.current,
      view = el.getBoundingClientRect();
    const mid = view.top + view.height * 0.45;
    let best = Infinity,
      candidate = idx;
    for (const frame of el.querySelectorAll(".frame")) {
      const r = frame.getBoundingClientRect();
      const gap = Math.max(0, r.top - mid, mid - r.bottom);
      if (gap < best) {
        best = gap;
        candidate = Number(frame.dataset.page);
      }
    }
    if (
      el.scrollTop + el.clientHeight >= el.scrollHeight - 1 &&
      el.scrollHeight > el.clientHeight
    )
      candidate = doc.pages.length - 1;
    if (candidate !== idx) {
      clear();
      destination.current = null;
      index(candidate);
    }
  }
  function pick(a, additive) {
    const batch = members(p, [a.id]).map((b) => b.id);
    const next = additive
      ? ids.includes(a.id)
        ? ids.filter((i) => !batch.includes(i))
        : [...new Set([...ids, ...batch])]
      : ids.includes(a.id)
        ? ids
        : batch;
    choose(next);
    return next;
  }
  function setGroup(unlink) {
    toggleMulti(false);
    const group = unlink ? undefined : uid();
    update({
      items: p.items.map((a) => (ids.includes(a.id) ? { ...a, group } : a)),
    });
  }
  function moveItems(batch, dx, dy) {
    const offset = offsetWithin(p, boundsOf(batch), dx, dy);
    if (!offset.dx && !offset.dy) return;
    const keys = new Set(batch.map((a) => a.id));
    update({
      items: p.items.map((a) =>
        keys.has(a.id)
          ? { ...a, x: a.x + offset.dx, y: a.y + offset.dy, original: null }
          : a,
      ),
      masks: [
        ...(p.masks || []),
        ...batch.map((a) => a.original).filter(Boolean),
      ],
    });
  }

  function change(d, i = idx) {
    history((h) => [...h.slice(-59), { doc, idx }]);
    future([]);
    set(d);
    index(i);
  }
  function update(data) {
    change({
      ...doc,
      pages: doc.pages.map((a, i) => (i === idx ? { ...p, ...data } : a)),
    });
  }
  function patch(data, target = o) {
    if (!target) return;
    if (target.flow && data.text !== undefined && data.h > target.h) {
      const shift = data.h - target.h;
      update({
        items: p.items.map((a) =>
          a === target
            ? { ...a, ...data }
            : a.flow &&
                a.y > target.y + target.h * 0.6 &&
                a.x < target.x + target.w &&
                a.x + a.w > target.x
              ? { ...a, y: a.y + shift }
              : a,
        ),
      });
      return;
    }
    update({
      items: p.items.map((a) =>
        a.id === target.id ? { ...a, original: null, ...data } : a,
      ),
      masks: target.original ? [...(p.masks || []), target.original] : p.masks,
    });
  }
  function clear() {
    select(null);
    editing(null);
    more(-1);
  }
  function go(i) {
    jump.current = i !== idx;
    if (i === idx && allPages)
      stage.current.scrollTop +=
        sheet.current.getBoundingClientRect().top -
        stage.current.getBoundingClientRect().top -
        24;
    destination.current = null;
    if (window.innerWidth <= 760) panel("");
    clear();
    index(i);
    tool("Select");
  }
  function undo(forward = false) {
    const list = forward ? next : past,
      last = list.at(-1);
    if (!last) return;
    (forward ? history : future)((h) => [...h, { doc, idx }]);
    (forward ? future : history)(list.slice(0, -1));
    clear();
    jump.current = idx !== last.idx;
    set(last.doc);
    index(last.idx);
  }
  function add(a) {
    if (window.innerWidth <= 760) panel("");
    update({ items: [...p.items, a] });
    select(a.id);
    tool("Select");
    editing(null);
  }
  function addText(text = "Type here", size = 20, extra = {}) {
    const a = txt(
      text,
      Math.min(
        p.h - 100,
        Math.max(
          45,
          (stage.current.getBoundingClientRect().top -
            sheet.current.getBoundingClientRect().top +
            stage.current.clientHeight * 0.38) /
            z,
        ),
      ),
      size,
      72,
      p.w - 144,
      { color, ...extra },
    );
    add(a);
    editing(a.id);
  }
  function remove() {
    if (!selected.length) return;
    update({
      items: p.items.filter((a) => !ids.includes(a.id)),
      masks: [
        ...(p.masks || []),
        ...selected.map((a) => a.original).filter(Boolean),
      ],
    });
    clear();
  }
  function copyElement(cut = false) {
    if (!selected.length) return;
    copyTo({ items: structuredClone(selected), source: idx });
    destination.current = null;
    if (cut) remove();
    tell(
      (cut ? "Cut" : "Copied") + " · Choose a page and click where to paste",
    );
  }
  function place(a, at) {
    const factor = Math.min(1, p.w / a.w, p.h / a.h);
    const w = a.w * factor,
      h = a.h * factor;
    const bounds = sheet.current.getBoundingClientRect(),
      view = stage.current.getBoundingClientRect();
    const center = [
      (Math.max(view.left, bounds.left) +
        Math.min(view.right, bounds.right) -
        2 * bounds.left) /
        (2 * z),
      (Math.max(view.top, bounds.top) +
        Math.min(view.bottom, bounds.bottom) -
        2 * bounds.top) /
        (2 * z),
    ];
    const [cx, cy] = at || center;
    const x = Math.min(p.w - w, Math.max(0, cx - w / 2)),
      y = Math.min(p.h - h, Math.max(0, cy - h / 2));
    add({
      ...a,
      id: uid(),
      original: null,
      x,
      y,
      w,
      h,
      size: a.size * factor || undefined,
      weight: a.weight * factor || undefined,
    });
    modal("");
  }
  function pasteElement(duplicateHere = false) {
    const items = duplicateHere ? selected : clipboard?.items;
    if (!items?.length) return;
    const r = boundsOf(selected),
      b = sheet.current.getBoundingClientRect(),
      v = stage.current.getBoundingClientRect();
    const at =
      (!duplicateHere && destination.current) ||
      (r && (duplicateHere || clipboard.source === idx)
        ? [r.x + r.w / 2 + 16, r.y + r.h / 2 + 16]
        : [
            (Math.max(v.left, b.left) +
              Math.min(v.right, b.right) -
              2 * b.left) /
              (2 * z),
            (Math.max(v.top, b.top) +
              Math.min(v.bottom, b.bottom) -
              2 * b.top) /
              (2 * z),
          ]);
    const fresh = pasteItems(p, items, at);
    update({ items: [...p.items, ...fresh] });
    choose(fresh.map((a) => a.id));
    tool("Select");
    destination.current = null;
  }
  function duplicate() {
    pasteElement(true);
  }
  function reorder(from, to) {
    const items = [...p.items];
    items.splice(to, 0, ...items.splice(from, 1));
    update({ items });
  }
  function renumber(pages) {
    return pages.map((page, i) => ({
      ...page,
      items: page.items.map((a) =>
        a.band && a.pattern
          ? { ...a, text: a.pattern.replaceAll("{page}", String(i + 1)) }
          : a,
      ),
    }));
  }
  function insert(
    page = custom?.page || {
      ...blank(),
      h: p.h,
      pt: p.pt,
      items: p.items.filter((a) => a.band),
    },
    after = idx,
  ) {
    const pages = [...doc.pages];
    pages.splice(after + 1, 0, {
      ...page,
      items: cloneItems(page.items),
    });
    change({ ...doc, pages: renumber(pages) }, after + 1);
    go(after + 1);
    panel("Pages");
  }
  function pageAction(i, action) {
    if (action === "Duplicate") return insert(doc.pages[i], i);
    let pages = [...doc.pages],
      a = pages.splice(i, 1)[0],
      j = Math.min(i, pages.length - 1);
    if (action !== "Delete") {
      j = i + (action === "Move up" ? -1 : 1);
      pages.splice(j, 0, a);
    }
    change({ ...doc, pages: renumber(pages) }, j);
    go(j);
  }
  function openTab(t) {
    panel(tab === t ? "" : t);
    tool(t === "Draw" && tab !== t ? "Draw" : "Select");
    more(-1);
    if (t === "Draw") select(null);
  }
  useEffect(() => {
    const key = (e) => {
      if (
        !dialog &&
        !busy &&
        (e.ctrlKey || e.metaKey) &&
        ["p", "s"].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        if (edit) flushSync(() => document.activeElement.blur());
        if (e.key.toLowerCase() === "s") action.current.project();
        else action.current.print();
        return;
      }
      if (e.key === "Escape") {
        gesture.current = null;
        guiding(null);
        highlight(null);
        translate(null);
        toggleMulti(false);
        document.activeElement.blur();
        modal("");
        clear();
        tool("Select");
        return;
      }
      if (
        dialog ||
        busy ||
        e.target.closest(
          "input,select,textarea,[contenteditable=true],[contenteditable=plaintext-only]",
        )
      )
        return;
      let k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === "a") {
          e.preventDefault();
          choose(p.items.map((a) => a.id));
          tool("Select");
          return;
        }
        if ((k === "c" || k === "x") && selected.length) {
          e.preventDefault();
          copyElement(k === "x");
          return;
        }
        if (k === "v" && clipboard) {
          e.preventDefault();
          pasteElement();
          return;
        }
        if (["+", "=", "-", "0"].includes(k)) {
          e.preventDefault();
          if (k === "0") scale(null);
          else zoomBy(k === "-" ? -0.1 : 0.1);
          return;
        }
        if (k === "g") {
          e.preventDefault();
          if (multi) setGroup(e.shiftKey || !!grouped);
          else showGrid(!grid);
          return;
        }
        if (["z", "y", "s", "d"].includes(k)) {
          e.preventDefault();
          if (k === "s") project();
          else if (k === "d") duplicate();
          else undo(k === "y" || e.shiftKey);
        }
      } else if (selected.length && ["Delete", "Backspace"].includes(e.key)) {
        e.preventDefault();
        remove();
      } else if (selected.length && k.startsWith("arrow")) {
        e.preventDefault();
        let n = e.shiftKey ? 10 : 1;
        moveItems(
          selected,
          n * ((k === "arrowright") - (k === "arrowleft")),
          n * ((k === "arrowdown") - (k === "arrowup")),
        );
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    const el = stage.current;
    const wheel = (e) => {
      if (dialog || busy || !(e.ctrlKey || e.metaKey) || !e.deltaY) return;
      e.preventDefault();
      const before = sheet.current.getBoundingClientRect();
      const fx = (e.clientX - before.left) / before.width,
        fy = (e.clientY - before.top) / before.height;
      flushSync(() => zoomBy(e.deltaY < 0 ? 0.1 : -0.1));
      const after = sheet.current.getBoundingClientRect();
      el.scrollBy(
        after.left + fx * after.width - e.clientX,
        after.top + fy * after.height - e.clientY,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [z, dialog, busy]);
  function useTemplate(keep) {
    const size = p.pt || 595.28;
    const page = paperPage(template.page, [size, (size * p.h) / p.w]);
    const items = cloneItems(page.items);
    if (keep) items.push(...p.items);
    const pages = [...doc.pages];
    pages[idx] = {
      ...page,
      items,
      ...(keep && p.src ? { src: p.src, scan: p.scan, masks: p.masks } : {}),
    };
    change({ ...doc, pages: renumber(pages) });
    clear();
    modal("");
    panel("Pages");
  }
  function project() {
    save(
      new Blob([JSON.stringify({ ...doc, formatVersion: 1 })], {
        type: "application/json",
      }),
      doc.name + ".folio",
    );
    modal("");
  }
  async function load(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    wait("Opening document…");
    try {
      const d = /\.pdf$/i.test(file.name)
        ? await readPdf(file, wait)
        : JSON.parse(await file.text());
      if (!d.pages?.length || typeof d.name !== "string") throw Error();
      for (let page of d.pages) {
        if (!(page.w > 0 && page.h > 0 && Array.isArray(page.items)))
          throw Error();
        for (let a of [page, ...page.items])
          if (
            a.src &&
            !/^data:image\/(png|jpeg|webp|gif);base64,|^\/studio\.jpg$/.test(
              a.src,
            )
          )
            throw Error();
      }
      change(d, 0);
      go(0);
      scale(null);
      panel(window.innerWidth <= 760 ? "" : "Pages");
      modal("");
      if (d.pages.some((page) => page.scan)) modal("Scan to text");
      else tell("Double-click a text block to edit it.");
    } catch {
      tell(
        "Could not open this document. Choose an unlocked PDF or a Folio project.",
      );
    } finally {
      wait("");
    }
  }
  async function image(e) {
    let f = e.target.files[0];
    if (!f) return;
    e.target.value = "";
    try {
      let img = await createImageBitmap(f),
        c = document.createElement("canvas"),
        r = Math.min(1, 2400 / Math.max(img.width, img.height));
      c.width = img.width * r;
      c.height = img.height * r;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      let w = Math.min(p.w * 0.6, (p.h * 0.6 * c.width) / c.height),
        h = (w * c.height) / c.width;
      if (id && photo.current.dataset.replace === id)
        patch({ src: c.toDataURL() });
      else
        add(
          item("image", (p.w - w) / 2, (p.h - h) / 2, w, h, {
            src: c.toDataURL("image/png"),
          }),
        );
      delete photo.current.dataset.replace;
      img.close();
    } catch {
      tell("Choose a PNG, JPEG or WebP image.");
    }
  }
  async function exportPdf(sharing = false) {
    modal("");
    wait("Preparing PDF…");
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-30000px;top:0";
    document.body.append(host);
    const root = createRoot(host);
    try {
      const { PDFDocument } = await import("pdf-lib"),
        out = await PDFDocument.create(),
        fonts = new Map();
      for (const page of doc.pages)
        await writePage(
          out,
          page,
          host,
          (a) => flushSync(() => root.render(<Flat p={a} width={a.w} />)),
          fonts,
        );
      const file = new File([await out.save()], doc.name + ".pdf", {
        type: "application/pdf",
      });
      if (sharing === "print") {
        attach(file);
        modal("Print preview");
      } else if (sharing === true) {
        attach(file);
        modal("Email PDF");
      } else save(file, file.name);
    } catch (err) {
      console.error(err);
      tell("PDF export failed. Save your editable project first.");
    } finally {
      root.unmount();
      host.remove();
      wait("");
    }
  }

  async function ocr(all = false) {
    modal("");
    wait("Starting local OCR…");
    try {
      const pages = [...doc.pages];
      let count = 0;
      for (const [i, page] of pages.entries()) {
        const source = all
          ? page.scan
            ? page.src
            : null
          : i === idx
            ? o?.kind === "image"
              ? o.src
              : page.src
            : null;
        if (!source) continue;
        try {
          const selected = !all && o?.kind === "image";
          const items = await recognize(source, selected ? o.w : page.w, wait);
          pages[i] = selected
            ? {
                ...page,
                items: page.items
                  .filter((a) => a !== o)
                  .concat(
                    items.map((a) => ({ ...a, x: a.x + o.x, y: a.y + o.y })),
                  ),
              }
            : {
                ...page,
                src: null,
                scan: false,
                masks: [],
                items: [...items, ...page.items.filter((a) => !a.original)],
              };
          count++;
        } catch (err) {
          console.error(err);
        }
      }
      if (count) {
        change({ ...doc, pages });
        clear();
        tell("OCR rebuilt " + count + " page(s). Review the text for errors.");
      } else tell("No English text recognized. Try a clearer scan.");
    } finally {
      wait("");
    }
  }
  async function isolate(paper) {
    wait(paper ? "Removing paper…" : "Separating subject locally…");
    try {
      patch({ src: await cutout(o.src, paper) });
    } catch (err) {
      console.error(err);
      tell("Could not isolate a subject. Try removing white paper.");
    } finally {
      wait("");
    }
  }
  function applyLayout(fn, all) {
    change({
      ...doc,
      pages: doc.pages.map((page, i) =>
        all || i === idx ? fn(page, i) : page,
      ),
    });
    clear();
    modal("");
  }
  const backgrounds = o?.kind === "image" && (
    <>
      <B
        icon={I.Scissors}
        label="Remove background"
        onClick={() => isolate(false)}
      >
        Remove background
      </B>
      <button className="border" onClick={() => isolate(true)}>
        Remove white paper
      </button>
    </>
  );
  function point(e) {
    let b = sheet.current.getBoundingClientRect();
    return [(e.clientX - b.left) / z, (e.clientY - b.top) / z];
  }
  function down(e) {
    if (e.button !== 0 || !e.isPrimary) return;
    more(-1);
    const frame = e.target.closest(".frame");
    const element = e.target.closest("[data-element]");
    const i = frame ? Number(frame.dataset.page) : idx;
    const page = doc.pages[i];
    if (e.target.closest('[contenteditable="plaintext-only"]')) return;
    if (edit) flushSync(() => document.activeElement.blur());
    if (i !== idx)
      flushSync(() => {
        clear();
        index(i);
        destination.current = null;
      });
    if (mode === "Select") {
      if (!frame) {
        clear();
        return;
      }
      if (e.target.closest(".object") && !element) return;
      const start = point(e);
      const a = page.items.find((v) => v.id === element?.dataset.element);
      destination.current = clipboard && !a ? start : null;
      const additive = e.shiftKey || multiMode;
      const current = i === idx ? ids : [];
      if (a) {
        const batch = members(page, [a.id]).map((v) => v.id);
        const next = current.includes(a.id)
          ? current
          : additive
            ? [...new Set([...current, ...batch])]
            : batch;
        choose(next);
        const items = page.items.filter((v) => next.includes(v.id));
        gesture.current = {
          type: "drag",
          start,
          items,
          r: boundsOf(items),
          onTap:
            additive && current.includes(a.id)
              ? current.filter((k) => !batch.includes(k))
              : null,
        };
      } else {
        if (!additive) clear();
        if (e.pointerType === "touch" && !multiMode) return;
        gesture.current = { type: "box", start, base: additive ? current : [] };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current =
      mode === "Draw"
        ? [point(e)]
        : [
            e.clientX,
            e.clientY,
            stage.current.scrollLeft,
            stage.current.scrollTop,
          ];
  }
  function move(e) {
    let g = gesture.current;
    if (!g || !e.isPrimary) return;
    if (g.type) {
      const [x, y] = point(e),
        [sx, sy] = g.start;
      if (!g.moved && Math.hypot(x - sx, y - sy) * z < 4) return;
      if (!g.moved) e.currentTarget.setPointerCapture(e.pointerId);
      g.moved = true;
      if (g.type === "box") {
        const r = {
          x: Math.min(x, sx),
          y: Math.min(y, sy),
          w: Math.abs(x - sx),
          h: Math.abs(y - sy),
        };
        highlight(r);
        const hits = p.items.filter(
          (a) =>
            a.x < r.x + r.w &&
            a.y < r.y + r.h &&
            a.x + a.w > r.x &&
            a.y + a.h > r.y,
        );
        choose(
          members(p, [...g.base, ...hits.map((a) => a.id)]).map((a) => a.id),
        );
        destination.current = null;
      } else {
        const { dx, dy } = offsetWithin(p, g.r, x - sx, y - sy);
        const m = measure(
          g.r,
          { x: g.r.x + dx, y: g.r.y + dy },
          p,
          e.altKey ? Infinity : z,
        );
        g.offset = offsetWithin(p, g.r, m.x - g.r.x, m.y - g.r.y);
        translate(g.offset);
        guiding(m);
      }
      return;
    }
    if (mode === "Hand") {
      stage.current.scrollTo(g[2] + g[0] - e.clientX, g[3] + g[1] - e.clientY);
      return;
    }
    if (mode === "Draw") {
      g.push(point(e));
      draw(stroke(g, color, weight, false));
    }
  }
  function up(e) {
    if (!e.isPrimary) return;
    let g = gesture.current;
    gesture.current = null;
    highlight(null);
    translate(null);
    guiding(null);
    if (g?.onTap && !g.moved && e.type !== "pointercancel") choose(g.onTap);
    if (g?.offset && e.type !== "pointercancel")
      moveItems(g.items, g.offset.dx, g.offset.dy);
    draw(null);
    if (g && mode === "Draw" && g.length > 1)
      update({ items: [...p.items, stroke(g, color, weight, smart)] });
  }
  const zoomBy = (n) =>
    scale(Math.max(0.15, Math.min(3, Math.round((z + n) * 100) / 100)));
  const swatch = (v, fn) => (
    <label className="swatch" title="Choose color" style={{ background: v }}>
      <input type="color" value={v} onChange={(e) => fn(e.target.value)} />
    </label>
  );
  const toggle = (v, fn) => (
    <button
      className={"switch " + (v ? "on" : "")}
      role="switch"
      aria-checked={v}
      onClick={() => fn(!v)}
    >
      <i />
    </button>
  );
  const format = (data) =>
    isText ? patch(data) : addText("Type here", data.size || 22, data);
  const objectTools = !!selected.length && (
    <>
      <em />
      <B icon={I.Copy} label="Copy element" onClick={() => copyElement()} />
      <B icon={I.CopyPlus} label="Duplicate" onClick={duplicate} />
      <B icon={I.Trash2} label="Delete" onClick={remove} />
    </>
  );
  const fonts = [
    "Inter",
    "Arial",
    "Times New Roman",
    "Georgia",
    "Verdana",
    "Courier New",
  ];
  const position = p.items.indexOf(o);
  useEffect(() => {
    if (!past.length) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [past.length]);
  const size = isText ? o.size : 16;
  function templateSave(e) {
    e.preventDefault();
    const t = { name: e.target.title.value, id: uid(), page: p },
      all = [...templates, t];
    if (remember("templates", all)) {
      library(all);
      if (e.target.use.checked) {
        remember("default", t.id);
        defaultId(t.id);
      }
      modal("");
      panel("Templates");
    }
  }
  return (
    <div
      className={dark ? "app dark" : "app"}
      style={{
        "--accent": dark && theme === "#181818" ? "#f1f1f3" : theme,
        "--contrast":
          dark && theme === "#181818"
            ? "#131416"
            : parseInt(theme.slice(1, 3), 16) * 0.3 +
                  parseInt(theme.slice(3, 5), 16) * 0.59 +
                  parseInt(theme.slice(5), 16) * 0.11 >
                155
              ? "#111"
              : "white",
      }}
      onClick={(e) => {
        if (!e.target.closest(".dots,.popup")) more(-1);
      }}
    >
      <input
        hidden
        type="file"
        accept={
          window.matchMedia("(pointer: coarse)").matches
            ? undefined
            : ".folio,.pdf,application/pdf"
        }
        ref={input}
        onChange={load}
      />
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        ref={photo}
        onChange={image}
      />
      <header>
        <div className="brand">
          <svg viewBox="0 0 32 34" width="30">
            <path
              fill="currentColor"
              d="M1 8L22 0v8L1 16zm0 11L31 7v8L1 27zm0 11l17-7v7l-17 4z"
            />
          </svg>
          Folio
        </div>
        <em />
        <B label="File" onClick={() => modal("File")}>
          File
          <I.ChevronDown size={14} />
        </B>
        <em />
        <B
          icon={I.Undo2}
          label="Undo"
          disabled={!past.length}
          onClick={() => undo()}
        />
        <B
          icon={I.Redo2}
          label="Redo"
          disabled={!next.length}
          onClick={() => undo(true)}
        />
        <div className="title">
          <B label="Rename document" onClick={() => modal("Rename document")}>
            {doc.name}
            <I.Pencil size={14} />
          </B>
        </div>
        <div className="right">
          <a
            className="editorLink"
            target="_blank"
            rel="noopener noreferrer"
            href="https://editmypdf-ric.vercel.app/"
            title="Open PDF Editor"
            aria-label="Open PDF Editor"
          >
            <I.ExternalLink size={16} />
            <span>PDF Editor</span>
          </a>
          <B icon={I.Save} label="Save .folio" onClick={project} />
          <B
            icon={I.Printer}
            label="Print PDF"
            onClick={() => exportPdf("print")}
          />
          <B icon={I.Mail} label="Email PDF" onClick={() => exportPdf(true)} />
          <B
            label="Settings"
            icon={I.Settings}
            onClick={() => modal("Settings")}
          />
          <em />
          <button className="border" onClick={() => input.current.click()}>
            <I.Upload size={16} />
            Open PDF / .folio
          </button>
          <button className="primary" onClick={exportPdf}>
            <I.Download size={16} />
            Export PDF
          </button>
        </div>
      </header>
      <main>
        <nav>
          {Object.entries(tools).map(([t, Icon]) => (
            <B key={t} active={tab === t} label={t} onClick={() => openTab(t)}>
              <Icon size={22} strokeWidth={1.7} />
              {t}
            </B>
          ))}
        </nav>
        {tab && (
          <aside>
            <h3>
              {tab}
              {tab === "Pages" && <small>{doc.pages.length}</small>}
              <B
                icon={I.PanelLeftClose}
                label="Collapse panel"
                onClick={() => panel("")}
              />
            </h3>
            {tab === "Pages" ? (
              <>
                <div className="thumbs">
                  {doc.pages.map((a, i) => (
                    <div
                      className={"thumb " + (idx === i ? "chosen" : "")}
                      key={i}
                    >
                      <span>{i + 1}</span>
                      <button
                        className="mini"
                        aria-label={"Page " + (i + 1)}
                        onClick={() => go(i)}
                      >
                        <Flat p={a} width={Math.min(136, (200 * a.w) / a.h)} />
                      </button>
                      <button
                        className="dots"
                        aria-label="Page options"
                        onClick={() => more(menu === i ? -1 : i)}
                      >
                        <I.Ellipsis size={17} />
                      </button>
                      {menu === i && (
                        <div className="popup">
                          {["Duplicate", "Move up", "Move down", "Delete"].map(
                            (a, j) => (
                              <button
                                key={a}
                                disabled={
                                  (j === 1 && !i) ||
                                  (j === 2 && i === doc.pages.length - 1) ||
                                  (j === 3 && doc.pages.length === 1)
                                }
                                onClick={() => pageAction(i, a)}
                              >
                                {a}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="add">
                  <button className="border" onClick={() => insert()}>
                    <I.Plus size={17} />
                    Add page
                  </button>
                  <B
                    icon={I.ChevronDown}
                    label="Page templates"
                    onClick={() => panel("Templates")}
                  />
                </div>
              </>
            ) : (
              <section>
                {tab === "Layout" && (
                  <>
                    <button
                      className="border"
                      onClick={() => modal("Paper size")}
                    >
                      <I.Scaling size={16} />
                      Paper size
                    </button>
                    <button
                      className="border"
                      onClick={() => modal("Headers & footers")}
                    >
                      Headers & footers
                    </button>
                    <div className="row">
                      ¼ inch grid{toggle(grid, showGrid)}
                    </div>
                    <p>
                      Drag to see edge distances in inches. Objects snap to page
                      centers. Hold Alt to bypass snapping.
                    </p>
                    {o && (
                      <>
                        <button
                          className="border"
                          onClick={() => patch({ x: (p.w - o.w) / 2 })}
                        >
                          Center horizontally
                        </button>
                        <button
                          className="border"
                          onClick={() => patch({ y: (p.h - o.h) / 2 })}
                        >
                          Center vertically
                        </button>
                      </>
                    )}
                    <button
                      className="border"
                      onClick={() => modal("Scan to text")}
                    >
                      Scan to text · OCR
                    </button>
                    <button onClick={() => modal("Shortcuts")}>
                      Keyboard shortcuts
                    </button>
                  </>
                )}
                {tab === "Templates" && (
                  <>
                    <button
                      className="border"
                      onClick={() => modal("Save template")}
                    >
                      Save current page
                    </button>
                    <button
                      className="border"
                      onClick={() => modal("Headers & footers")}
                    >
                      Headers & footers
                    </button>
                    <button className="border" onClick={() => insert(blank())}>
                      Add blank A4 page
                    </button>
                    <p>
                      Click a preview to add a new page, or apply it to this
                      page. Star a template to make it the default.
                    </p>
                    {[
                      ...templates,
                      ...sample().pages.map((page, i) => ({
                        page,
                        name: ["Cover", "Overview", "Scope"][i],
                        builtin: true,
                        id: "preset" + i,
                      })),
                    ].map((t) => (
                      <div className="card" key={t.id}>
                        <button className="mini" onClick={() => insert(t.page)}>
                          <Flat p={t.page} width={120} />
                        </button>
                        <button
                          className="border"
                          onClick={() => {
                            chooseTemplate(t);
                            modal("Use this template");
                          }}
                        >
                          Use this template
                        </button>
                        <div className="row">
                          {t.name}
                          <button
                            title="Set default"
                            onClick={() => {
                              let k = t.id === def ? "" : t.id;
                              defaultId(k);
                              remember("default", k);
                            }}
                          >
                            <I.Star
                              size={16}
                              fill={t.id === def ? "currentColor" : "none"}
                            />
                          </button>
                          {!t.builtin && (
                            <B
                              label="Remove template"
                              icon={I.Trash2}
                              onClick={() => {
                                const all = templates.filter((a) => a !== t);
                                library(all);
                                remember("templates", all);
                              }}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}
                {tab === "Text" && (
                  <>
                    <button
                      className="border"
                      onClick={() => modal("Word flow")}
                    >
                      Edit full document
                    </button>
                    <button className="primary" onClick={() => addText()}>
                      + Add text box
                    </button>
                    {[
                      ["Heading", 48],
                      ["Subheading", 30],
                      ["Body text", 18],
                    ].map(([s, n]) => (
                      <button
                        className="border"
                        style={{
                          fontSize: n * 0.55 + 4,
                          fontWeight: n > 25 ? 600 : 400,
                        }}
                        key={s}
                        onClick={() => addText(s, n, { bold: n > 25 })}
                      >
                        {s}
                      </button>
                    ))}
                    <p>
                      Double-click text to write. Drag a box to move it or use
                      its handles to change the width.
                    </p>
                    {isText && (
                      <>
                        <label>
                          Line spacing
                          <input
                            type="range"
                            min="1"
                            max="3"
                            step=".1"
                            value={o.leading || 1.18}
                            onChange={(e) =>
                              patch({ leading: +e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Letter spacing
                          <input
                            type="range"
                            min="-4"
                            max="15"
                            step=".2"
                            value={o.spacing || 0}
                            onChange={(e) =>
                              patch({ spacing: +e.target.value })
                            }
                          />
                        </label>
                        <button
                          className="border"
                          onClick={() =>
                            patch({
                              text: o.text
                                .split("\n")
                                .map((s) =>
                                  s.startsWith("• ") ? s.slice(2) : "• " + s,
                                )
                                .join("\n"),
                            })
                          }
                        >
                          Toggle bullets
                        </button>
                      </>
                    )}
                  </>
                )}
                {tab === "Elements" && (
                  <>
                    <div className="row">Fill color{swatch(color, ink)}</div>
                    <ShapePicker
                      place={place}
                      color={color}
                      custom={() => modal("Custom shape")}
                    />
                    <div className="grid polygons">
                      {[
                        "Rectangle",
                        "Circle",
                        "Line",
                        "Outline",
                        "Ring",
                        "Mark",
                      ].map((s, i) => (
                        <B
                          key={s}
                          label={s}
                          onClick={() =>
                            place(
                              item(
                                [
                                  "rect",
                                  "circle",
                                  "rect",
                                  "rect",
                                  "circle",
                                  "mark",
                                ][i],
                                180,
                                240,
                                180,
                                [120, 180, 3, 120, 180, 132][i],
                                { outline: i === 3 || i === 4, color },
                              ),
                            )
                          }
                        >
                          {React.createElement(
                            [
                              I.RectangleHorizontal,
                              I.Circle,
                              I.Minus,
                              I.Square,
                              I.Circle,
                              I.ChartNoAxesColumnIncreasing,
                            ][i],
                            { size: 33, fill: i < 2 ? "currentColor" : "none" },
                          )}
                        </B>
                      ))}
                    </div>
                    {o?.kind === "polygon" && (
                      <button
                        className="border"
                        onClick={() => patch({ outline: !o.outline })}
                      >
                        {o.outline ? "Fill shape" : "Outline only"}
                      </button>
                    )}
                  </>
                )}
                {tab === "Images" && (
                  <>
                    <button
                      className="border"
                      onClick={() => {
                        delete photo.current.dataset.replace;
                        photo.current.click();
                      }}
                    >
                      <I.ImagePlus size={19} />
                      Add photo
                    </button>
                    <p>PNG, JPEG or WebP from this device.</p>
                    {backgrounds}
                    {o?.kind === "image" && (
                      <button
                        className="border"
                        onClick={() => modal("Scan to text")}
                      >
                        Image to text · OCR
                      </button>
                    )}
                    {o?.kind === "image" && (
                      <>
                        <button
                          className="border"
                          onClick={() =>
                            patch({
                              fit: o.fit === "contain" ? "cover" : "contain",
                            })
                          }
                        >
                          {o.fit === "contain"
                            ? "Fill frame"
                            : "Fit inside frame"}
                        </button>
                        <button
                          className="border"
                          onClick={() => {
                            photo.current.dataset.replace = o.id;
                            photo.current.click();
                          }}
                        >
                          Replace photo
                        </button>
                      </>
                    )}
                  </>
                )}
                {tab === "Draw" && (
                  <>
                    <button
                      className="primary"
                      onClick={() => tool(mode === "Draw" ? "Select" : "Draw")}
                    >
                      {mode === "Draw" ? "Finish drawing" : "Start drawing"}
                    </button>
                    <div className="row">Ink{swatch(color, ink)}</div>Width ·{" "}
                    {weight} px
                    <input
                      type="range"
                      min="1"
                      max="28"
                      value={weight}
                      onChange={(e) => pen(+e.target.value)}
                    />
                    <div className="row">
                      Detect shapes
                      {toggle(smart, (v) => {
                        snap(v);
                        remember("smart", v);
                      })}
                    </div>
                    <p>
                      Draw a line, circle or rectangle in one stroke to
                      straighten it automatically.
                    </p>
                  </>
                )}
                {tab === "Seal" && (
                  <>
                    <button
                      className="border"
                      onClick={() => {
                        delete photo.current.dataset.replace;
                        photo.current.click();
                      }}
                    >
                      <I.Upload size={16} />
                      Upload seal
                    </button>
                    {backgrounds}
                    <p>
                      For scanned seals, use Remove white paper to preserve fine
                      ink details.
                    </p>
                    <div style={{ width: 160, height: 160, margin: "auto" }}>
                      <Art
                        o={{ ...seal, kind: "seal", color, id: "preview" }}
                      />
                    </div>
                    {Object.keys(seal).map((k) => (
                      <label key={k}>
                        {k} text
                        <input
                          maxLength={k === "center" ? 10 : 26}
                          value={seal[k]}
                          onChange={(e) =>
                            stamp({
                              ...seal,
                              [k]: e.target.value.toUpperCase(),
                            })
                          }
                        />
                      </label>
                    ))}
                    <div className="row">Color{swatch(color, ink)}</div>
                    <button
                      className="primary"
                      onClick={() =>
                        add(
                          item("seal", 260, 375, 200, 200, { ...seal, color }),
                        )
                      }
                    >
                      Add seal
                    </button>
                    <p>
                      Decorative seal only. It does not certify or authenticate
                      a document.
                    </p>
                  </>
                )}
                {tab === "Layers" && (
                  <>
                    {[...p.items].reverse().map((a, i) => (
                      <button
                        className={
                          ids.includes(a.id) ? "layer current" : "layer"
                        }
                        key={a.id}
                        onClick={(e) => pick(a, e.shiftKey || multiMode)}
                      >
                        {a.text || a.name || a.kind}
                      </button>
                    ))}
                    {o && (
                      <div className="row">
                        <button
                          disabled={position === p.items.length - 1}
                          onClick={() => reorder(position, position + 1)}
                        >
                          Forward
                        </button>
                        <button
                          disabled={!position}
                          onClick={() => reorder(position, position - 1)}
                        >
                          Backward
                        </button>
                      </div>
                    )}
                    <div className="row">
                      Page color{swatch(p.bg, (bg) => update({ bg }))}
                    </div>
                  </>
                )}
              </section>
            )}
          </aside>
        )}
        <div className="workspace">
          <div className="bar">
            {["Select", "Hand"].map((s, i) => (
              <B
                key={s}
                icon={i ? I.Hand : I.MousePointer2}
                label={s}
                active={mode === s}
                onClick={() => tool(s)}
              />
            ))}
            <em />
            <B
              icon={I.BoxSelect}
              label="Multi-select"
              active={multiMode}
              onClick={() => {
                if (!multiMode)
                  tell("Select elements together · Tap again to deselect");
                toggleMulti(!multiMode);
                tool("Select");
              }}
            />
            {multi ? (
              <>
                <span className="count">{selected.length} selected</span>
                <B
                  icon={grouped ? I.Ungroup : I.Group}
                  label={grouped ? "Ungroup" : "Group"}
                  onClick={() => setGroup(!!grouped)}
                >
                  {grouped ? "Ungroup" : "Group"}
                </B>
              </>
            ) : !o || isText ? (
              <>
                <select
                  aria-label="Font"
                  value={isText ? o.font : "Inter"}
                  onChange={(e) => format({ font: e.target.value })}
                >
                  {fonts.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
                <div className="size">
                  <B
                    icon={I.Minus}
                    label="Decrease font"
                    onClick={() => format({ size: Math.max(4, size - 1) })}
                  />
                  <input
                    aria-label="Font size"
                    type="number"
                    key={size}
                    defaultValue={Math.round(size)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.target.blur();
                    }}
                    onBlur={(e) => {
                      if (+e.target.value !== Math.round(size))
                        format({
                          size: Math.min(300, Math.max(4, +e.target.value)),
                        });
                    }}
                  />
                  <B
                    icon={I.Plus}
                    label="Increase font"
                    onClick={() => format({ size: size + 1 })}
                  />
                </div>
                <em />
                {["bold", "italic", "underline"].map((k, i) => (
                  <B
                    key={k}
                    label={k}
                    icon={[I.Bold, I.Italic, I.Underline][i]}
                    active={isText && o[k]}
                    onClick={() => format({ [k]: !o?.[k] })}
                  />
                ))}
                <label
                  className="letter"
                  style={{ borderColor: o?.color || color }}
                >
                  A
                  <input
                    type="color"
                    value={o?.color || color}
                    onChange={(e) =>
                      isText
                        ? patch({ color: e.target.value })
                        : ink(e.target.value)
                    }
                  />
                </label>
                <em />
                <B
                  icon={
                    o?.align === "center"
                      ? I.TextAlignCenter
                      : o?.align === "right"
                        ? I.TextAlignEnd
                        : I.TextAlignStart
                  }
                  label="Cycle alignment"
                  onClick={() =>
                    format({
                      align:
                        o?.align === "center"
                          ? "right"
                          : o?.align === "right"
                            ? "left"
                            : "center",
                    })
                  }
                />
                <B
                  icon={I.List}
                  label="Bullet list"
                  onClick={() =>
                    isText
                      ? patch({
                          text: o.text
                            .split("\n")
                            .map((s) =>
                              s.startsWith("• ") ? s.slice(2) : "• " + s,
                            )
                            .join("\n"),
                        })
                      : addText("• List item")
                  }
                />
              </>
            ) : (
              <>
                {o.kind !== "image" &&
                  swatch(o.color, (color) => patch({ color }))}
                Opacity
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={o.opacity ?? 1}
                  onChange={(e) => patch({ opacity: +e.target.value })}
                />
                <B
                  icon={I.RotateCw}
                  label="Rotate"
                  onClick={() => patch({ angle: ((o.angle || 0) + 90) % 360 })}
                />
                <B
                  icon={I.Layers}
                  label="Arrange layers"
                  onClick={() => panel("Layers")}
                />
              </>
            )}
            {objectTools}
            {clipboard && (
              <B
                icon={I.ClipboardPaste}
                label="Paste element"
                onClick={() => pasteElement()}
              />
            )}
          </div>
          <div
            ref={stage}
            className={
              "stage " +
              mode +
              (multiMode ? " additive" : "") +
              (allPages ? " continuous" : "")
            }
            onScroll={followScroll}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            {doc.pages.map((page, i) =>
              i !== idx && !allPages ? null : (
                <div
                  key={i}
                  className="frame"
                  data-page={i}
                  style={{ width: page.w * z, height: page.h * z }}
                >
                  {allPages && (
                    <span className="pageCaption">Page {i + 1}</span>
                  )}
                  {i !== idx ? (
                    <InactivePage p={page} width={page.w * z} />
                  ) : (
                    <div
                      ref={sheet}
                      className="sheet"
                      style={{
                        width: p.w,
                        height: p.h,
                        background: p.bg,
                        transform: "scale(" + z + ")",
                      }}
                    >
                      <Back p={p} />
                      {(guide || grid) && (
                        <div
                          className="guides"
                          style={{
                            "--step": (p.w * 18) / (p.pt || 595.28) + "px",
                          }}
                        >
                          {guide && (
                            <>
                              <i style={{ opacity: guide.cx ? 1 : 0.4 }} />
                              <b style={{ opacity: guide.cy ? 1 : 0.4 }} />
                            </>
                          )}
                        </div>
                      )}
                      {p.items.map((a) => (
                        <Rnd
                          key={a.id}
                          className={
                            "object " + (ids.includes(a.id) ? "selected" : "")
                          }
                          scale={z}
                          position={{
                            x:
                              a.x +
                              (delta && ids.includes(a.id) ? delta.dx : 0),
                            y:
                              a.y +
                              (delta && ids.includes(a.id) ? delta.dy : 0),
                          }}
                          size={{ width: a.w, height: a.h }}
                          bounds="parent"
                          minWidth={3}
                          minHeight={1}
                          disableDragging
                          enableResizing={
                            id === a.id &&
                            !edit &&
                            mode === "Select" &&
                            !multiMode
                          }
                          onResizeStart={() => {
                            interaction.current = true;
                          }}
                          onDoubleClick={() => {
                            if (a.group || multiMode) return;
                            if (a.kind === "text") {
                              select(a.id);
                              editing(a.id);
                            } else if (a.kind === "image") panel("Images");
                          }}
                          onResizeStop={(e, d, el, delta, pos) => {
                            interaction.current = false;
                            patch(
                              { ...pos, w: el.offsetWidth, h: el.offsetHeight },
                              a,
                            );
                          }}
                          resizeHandleClasses={{
                            topLeft: "handle",
                            topRight: "handle",
                            bottomLeft: "handle",
                            bottomRight: "handle",
                          }}
                        >
                          <div
                            data-element={a.id}
                            style={{
                              width: "100%",
                              height: "100%",
                              opacity: a.opacity,
                              transform: "rotate(" + (a.angle || 0) + "deg)",
                              background:
                                edit === a.id ? a.original?.bg : undefined,
                            }}
                          >
                            <Art
                              o={a}
                              edit={edit === a.id}
                              finish={() => editing(null)}
                              commit={(data) => patch(data, a)}
                            />
                          </div>
                        </Rnd>
                      ))}
                      {multi && (
                        <div
                          className="selectionBounds"
                          style={box({
                            ...selectionBox,
                            x: selectionBox.x + (delta?.dx || 0),
                            y: selectionBox.y + (delta?.dy || 0),
                          })}
                        />
                      )}
                      {marquee && (
                        <div className="marquee" style={box(marquee)} />
                      )}
                      {draft && (
                        <div style={box(draft)}>
                          <Art o={draft} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
          {guide && <div className="distance">{guide.label}</div>}
          <footer>
            <div>
              <B
                icon={I.ChevronLeft}
                label="Previous page"
                disabled={!idx}
                onClick={() => go(idx - 1)}
              />
              Page <b>{idx + 1}</b> of {doc.pages.length}
              <B
                icon={I.ChevronRight}
                label="Next page"
                disabled={idx === doc.pages.length - 1}
                onClick={() => go(idx + 1)}
              />
              <B
                icon={allPages ? I.File : I.Files}
                label={allPages ? "Single page" : "Show all pages"}
                active={allPages}
                onClick={() => {
                  jump.current = true;
                  continuous(!allPages);
                }}
              >
                {allPages ? "Single page" : "Show all pages"}
              </B>
              <em />
              <B
                icon={I.Grid3X3}
                active={grid}
                label="Toggle grid"
                onClick={() => showGrid(!grid)}
              />
              <B
                icon={I.Scaling}
                label="Paper size"
                onClick={() => modal("Paper size")}
              >
                <span className="paperLabel">Paper size</span>
              </B>
              <B
                icon={I.Keyboard}
                label="Shortcuts"
                onClick={() => modal("Shortcuts")}
              />
            </div>
            <div>
              <B icon={I.Minus} label="Zoom out" onClick={() => zoomBy(-0.1)} />
              <input
                aria-label="Zoom"
                type="range"
                min=".15"
                max="2"
                step=".01"
                value={z}
                onChange={(e) => scale(+e.target.value)}
              />
              <B icon={I.Plus} label="Zoom in" onClick={() => zoomBy(0.1)} />
              <button onClick={() => scale(null)} title="Reset zoom">
                {Math.round(z * 100)}%
              </button>
              <em />
              <B
                icon={I.Maximize}
                label="Fit page"
                onClick={() =>
                  scale(
                    Math.min(
                      (area - 60) / p.w,
                      (stage.current.clientHeight - 45) / p.h,
                    ),
                  )
                }
              />
            </div>
          </footer>
        </div>
      </main>
      {dialog === "Print preview" && email && (
        <PrintPreview
          file={email}
          close={() => modal("")}
          download={() => save(email, email.name)}
        />
      )}
      {((dialog && dialog !== "Print preview") || busy) && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) modal("");
          }}
        >
          <article>
            <h3>
              {busy || dialog}
              {!busy && (
                <B icon={I.X} label="Close" onClick={() => modal("")} />
              )}
            </h3>
            {!busy && dialog === "File" && (
              <>
                <B icon={I.FilePlus2} onClick={() => modal("New document")}>
                  New document
                </B>
                <B icon={I.FolderOpen} onClick={() => input.current.click()}>
                  Open PDF or Folio project
                </B>
                <B icon={I.Text} onClick={() => modal("Word flow")}>
                  Edit full document
                </B>
                <B icon={I.Save} onClick={project}>
                  Save editable project (.folio)
                </B>
                <B
                  icon={I.LayoutTemplate}
                  onClick={() => modal("Save template")}
                >
                  Save page as template
                </B>
                <B icon={I.Printer} onClick={() => exportPdf("print")}>
                  Print PDF
                </B>
                <B icon={I.Download} onClick={exportPdf}>
                  Export PDF
                </B>
                <p>
                  Save a project before closing this tab. Your files stay on
                  this device.
                </p>
              </>
            )}
            {dialog === "Word flow" && (
              <Writer
                doc={doc}
                apply={(pages) => {
                  change({ ...doc, pages }, 0);
                  go(0);
                  modal("");
                  panel("Pages");
                }}
              />
            )}
            {dialog === "New document" && (
              <Paper
                creating
                p={p}
                apply={(size) => {
                  change(
                    {
                      name: "Untitled document",
                      pages: [paperPage(blank(), size)],
                    },
                    0,
                  );
                  go(0);
                  modal("");
                  scale(null);
                  panel("Pages");
                }}
              />
            )}
            {dialog === "Use this template" && template && (
              <>
                <p>
                  Apply {template.name} to page {idx + 1}. The paper size stays
                  the same. You can undo either choice.
                </p>
                <button className="primary" onClick={() => useTemplate(true)}>
                  Keep current content
                </button>
                <p>
                  Places the template behind your text and images. Move any
                  overlapping elements after applying.
                </p>
                <button className="border" onClick={() => useTemplate(false)}>
                  Replace page content
                </button>
                <button
                  onClick={() => {
                    insert(template.page);
                    modal("");
                  }}
                >
                  Add as new page
                </button>
              </>
            )}
            {dialog === "Paper size" && (
              <Paper
                p={p}
                apply={(size, all) =>
                  applyLayout((page) => paperPage(page, size), all)
                }
              />
            )}
            {dialog === "Headers & footers" && (
              <Stationery
                saved={rows}
                store={(v) => {
                  if (remember("rows", v)) {
                    saveRows(v);
                    tell("Template saved on this device");
                    return true;
                  }
                }}
                apply={(t, all) =>
                  applyLayout((page, i) => bands(page, t, i + 1), all)
                }
              />
            )}
            {dialog === "Shortcuts" && (
              <>
                {[
                  ["Zoom in / out", "Ctrl + / −"],
                  ["Zoom at cursor", "Ctrl + scroll"],
                  ["Print PDF", "Ctrl P"],
                  ["Reset zoom", "Ctrl 0"],
                  ["Select several", "Shift + click"],
                  ["Select page elements", "Ctrl A"],
                  ["Group / ungroup", "Ctrl G / Ctrl Shift G"],
                  ["Grid (no multi-selection)", "Ctrl G"],
                  ["Save project", "Ctrl S"],
                  ["Copy / cut element", "Ctrl C / X"],
                  ["Paste element", "Ctrl V"],
                  ["Duplicate", "Ctrl D"],
                  ["Undo / redo", "Ctrl Z / Y"],
                  ["Move by 10", "Shift + arrows"],
                  ["Disable snapping", "Hold Alt"],
                ].map(([a, b]) => (
                  <div key={a} className="row">
                    {a}
                    <b>{b}</b>
                  </div>
                ))}
                <p>Use Command instead of Ctrl on Mac.</p>
              </>
            )}
            {dialog === "Scan to text" && (
              <>
                <p>
                  English OCR runs on your device. It replaces the scan or
                  selected image with editable paragraphs. Pictures and complex
                  formatting may be lost. Undo restores the original.
                </p>
                {(p.src || o?.kind === "image") && (
                  <button className="primary" onClick={() => ocr(false)}>
                    {o?.kind === "image"
                      ? "Convert selected image"
                      : "Convert this page"}
                  </button>
                )}
                {doc.pages.some((a) => a.scan) && (
                  <button className="border" onClick={() => ocr(true)}>
                    Convert all scanned pages
                  </button>
                )}
                {!p.src && o?.kind !== "image" && (
                  <p>Import a scanned PDF or select an image to convert it.</p>
                )}
                <button onClick={() => modal("")}>Keep original</button>
              </>
            )}
            {dialog === "Email PDF" && email && (
              <>
                <strong>{email.name}</strong>
                <p>
                  Choose your email app to review the message and send it. Folio
                  never sends files automatically.
                </p>
                {navigator.canShare?.({ files: [email] }) && (
                  <button
                    className="primary"
                    onClick={async () => {
                      try {
                        await navigator.share({
                          files: [email],
                          title: doc.name,
                        });
                        modal("");
                      } catch (err) {
                        if (err.name !== "AbortError")
                          tell("Use the download option instead.");
                      }
                    }}
                  >
                    Share with attachment
                  </button>
                )}
                <button
                  className="border"
                  onClick={() => {
                    save(email, email.name);
                    location.href =
                      "mailto:?subject=" + encodeURIComponent(doc.name);
                  }}
                >
                  Download PDF & open email
                </button>
                <p>
                  For the download option, attach the downloaded PDF manually.
                </p>
              </>
            )}
            {dialog === "Rename document" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  change({ ...doc, name: e.target.title.value });
                  modal("");
                }}
              >
                <input
                  name="title"
                  defaultValue={doc.name}
                  required
                  autoFocus
                />
                <button className="primary">Rename</button>
              </form>
            )}
            {dialog === "Save template" && (
              <form onSubmit={templateSave}>
                <input
                  name="title"
                  defaultValue={doc.name}
                  required
                  autoFocus
                />
                <label>
                  <input type="checkbox" name="use" defaultChecked /> Use by
                  default for new pages
                </label>
                <button className="primary">Save template</button>
              </form>
            )}
            {dialog === "Custom shape" && (
              <ShapeMaker place={place} color={color} />
            )}
            {dialog === "Settings" && (
              <>
                <strong>Appearance</strong>
                <div className="modes">
                  {["Default", "Light", "Dark"].map((v, i) => (
                    <B
                      key={v}
                      active={appearance === v}
                      label={v}
                      icon={[I.Monitor, I.Sun, I.Moon][i]}
                      onClick={() => {
                        setAppearance(v);
                        remember("appearance", v);
                      }}
                    >
                      {v}
                    </B>
                  ))}
                </div>
                <p>
                  Default follows your device. Appearance changes the editor
                  only.
                </p>
                <div className="row">
                  Theme color{" "}
                  {swatch(theme, (v) => {
                    accent(v);
                    remember("theme", v);
                  })}
                </div>
                <div className="row">
                  {[
                    "#181818",
                    "#4857ca",
                    "#00685e",
                    "#b46134",
                    "#952b55",
                    "#8462a4",
                  ].map((v) => (
                    <button
                      key={v}
                      className="swatch"
                      aria-label={v}
                      style={{ background: v }}
                      onClick={() => {
                        accent(v);
                        remember("theme", v);
                      }}
                    />
                  ))}
                </div>
                <div className="row">
                  Detect drawn shapes
                  {toggle(smart, (v) => {
                    snap(v);
                    remember("smart", v);
                  })}
                </div>
                <div className="row">
                  Page background{swatch(p.bg, (bg) => update({ bg }))}
                </div>
                <p>
                  Preferences and saved templates stay in this browser.
                  Documents stay in memory until you save a project from File.
                </p>
              </>
            )}
          </article>
        </div>
      )}
      {notice && <div className="toast">{notice}</div>}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
