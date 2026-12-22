import { uid } from "./model";

export function boundsOf(items) {
  if (!items.length) return null;
  const x = Math.min(...items.map((a) => a.x)),
    y = Math.min(...items.map((a) => a.y));
  return {
    x,
    y,
    w: Math.max(...items.map((a) => a.x + a.w)) - x,
    h: Math.max(...items.map((a) => a.y + a.h)) - y,
  };
}
export function members(page, ids) {
  const chosen = new Set(ids);
  const groups = new Set(
    page.items.filter((a) => chosen.has(a.id) && a.group).map((a) => a.group),
  );
  return page.items.filter((a) => chosen.has(a.id) || groups.has(a.group));
}
export function offsetWithin(page, r, dx, dy) {
  return {
    dx: Math.max(-r.x, Math.min(page.w - r.x - r.w, dx)),
    dy: Math.max(-r.y, Math.min(page.h - r.y - r.h, dy)),
  };
}
export function cloneItems(items) {
  const groups = new Map();
  return items.map((a) => {
    if (a.group && !groups.has(a.group)) groups.set(a.group, uid());
    return { ...a, id: uid(), group: groups.get(a.group) };
  });
}
export function pasteItems(page, items, center) {
  const r = boundsOf(items),
    s = Math.min(1, page.w / r.w, page.h / r.h);
  const x = Math.max(0, Math.min(page.w - r.w * s, center[0] - (r.w * s) / 2)),
    y = Math.max(0, Math.min(page.h - r.h * s, center[1] - (r.h * s) / 2));
  return cloneItems(items).map((a) => ({
    ...a,
    x: x + (a.x - r.x) * s,
    y: y + (a.y - r.y) * s,
    w: a.w * s,
    h: a.h * s,
    size: a.size * s || undefined,
    weight: a.weight * s || undefined,
    spacing: a.spacing * s || 0,
    original: null,
    band: false,
    pattern: undefined,
  }));
}
