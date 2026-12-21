import React, { useState } from "react";
import { item } from "./model";

function normalized(points) {
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  return {
    w,
    h,
    points: points.map(([u, v]) => [(u - x) / (w || 1), (v - y) / (h || 1)]),
  };
}
function radial(count, inner = 1) {
  return normalized(
    Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * i) / count,
        r = i % 2 ? inner : 1;
      return [Math.sin(angle) * r, -Math.cos(angle) * r];
    }),
  ).points;
}
export const shapes = {
  Triangle: radial(3),
  Diamond: radial(4),
  Pentagon: radial(5),
  Hexagon: radial(6),
  Octagon: radial(8),
  Star: radial(10, 0.43),
  Burst: radial(24, 0.75),
  Heart: normalized(
    Array.from({ length: 96 }, (_, i) => {
      const t = (i * Math.PI) / 48;
      return [
        16 * Math.sin(t) ** 3,
        -13 * Math.cos(t) +
          5 * Math.cos(2 * t) +
          2 * Math.cos(3 * t) +
          Math.cos(4 * t),
      ];
    }),
  ).points,
  Arrow: [
    [0, 0.32],
    [0.6, 0.32],
    [0.6, 0],
    [1, 0.5],
    [0.6, 1],
    [0.6, 0.68],
    [0, 0.68],
  ],
  Chevron: [
    [0, 0],
    [0.6, 0],
    [1, 0.5],
    [0.6, 1],
    [0, 1],
    [0.4, 0.5],
  ],
  Trapezoid: [
    [0.22, 0],
    [0.78, 0],
    [1, 1],
    [0, 1],
  ],
  Parallelogram: [
    [0.24, 0],
    [1, 0],
    [0.76, 1],
    [0, 1],
  ],
  Cross: [
    [0.34, 0],
    [0.66, 0],
    [0.66, 0.34],
    [1, 0.34],
    [1, 0.66],
    [0.66, 0.66],
    [0.66, 1],
    [0.34, 1],
    [0.34, 0.66],
    [0, 0.66],
    [0, 0.34],
    [0.34, 0.34],
  ],
  Ribbon: [
    [0, 0],
    [1, 0],
    [0.84, 0.5],
    [1, 1],
    [0, 1],
    [0.16, 0.5],
  ],
  "Speech bubble": [
    [0, 0],
    [1, 0],
    [1, 0.75],
    [0.45, 0.75],
    [0.17, 1],
    [0.21, 0.75],
    [0, 0.75],
  ],
};
export function Polygon({
  points,
  color = "currentColor",
  w = 30,
  h = 30,
  outline = false,
  weight = 3,
}) {
  const pad = outline ? weight / 2 : 0;
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polygon
        points={points
          .map(([x, y]) =>
            [pad + x * (w - pad * 2), pad + y * (h - pad * 2)].join(","),
          )
          .join(" ")}
        fill={outline ? "none" : color}
        stroke={outline ? color : "none"}
        strokeWidth={weight}
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function ShapePicker({ place, color, custom }) {
  return (
    <>
      <button className="border" onClick={custom}>
        + Custom shape
      </button>
      <div className="grid polygons">
        {Object.entries(shapes).map(([name, points]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            onClick={() =>
              place(
                item(
                  "polygon",
                  0,
                  0,
                  160,
                  ["Arrow", "Trapezoid", "Ribbon", "Parallelogram"].includes(
                    name,
                  )
                    ? 100
                    : 160,
                  { points, color, name },
                ),
              )
            }
          >
            <Polygon points={points} />
          </button>
        ))}
      </div>
    </>
  );
}
export function ShapeMaker({ place, color }) {
  const [vertices, set] = useState([]),
    [outline, toggle] = useState(false),
    [snap, grid] = useState(true);
  const drag = React.useRef(-1);
  function point(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const get = (f) =>
      Math.max(
        0,
        Math.min(240, snap ? Math.round(f * 20) * 12 : Math.round(f * 240)),
      );
    return [
      get((e.clientX - rect.left) / rect.width),
      get((e.clientY - rect.top) / rect.height),
    ];
  }
  const { points, w, h } = normalized(vertices);
  const valid =
    w &&
    h &&
    points.some(
      ([x, y], i) =>
        i > 1 &&
        Math.abs(
          (x - points[0][0]) * (points[1][1] - points[0][1]) -
            (y - points[0][1]) * (points[1][0] - points[0][0]),
        ) > 0.00001,
    );
  return (
    <>
      <p>
        Click to add corners in order. Drag a corner to adjust it. The last
        corner connects to the first.
      </p>
      <svg
        className="maker"
        viewBox="0 0 240 240"
        aria-label="Custom shape canvas"
        onPointerDown={(e) => {
          const i = e.target.dataset.i;
          drag.current = i === undefined ? vertices.length : Number(i);
          e.currentTarget.setPointerCapture(e.pointerId);
          if (i === undefined) set([...vertices, point(e)]);
        }}
        onPointerMove={(e) => {
          if (drag.current >= 0 && e.buttons) {
            const v = point(e);
            set(vertices.map((a, i) => (i === drag.current ? v : a)));
          }
        }}
        onLostPointerCapture={() => (drag.current = -1)}
      >
        <polygon
          points={vertices.map((v) => v.join(",")).join(" ")}
          fill={outline ? "none" : color}
          fillOpacity=".8"
          stroke={color}
          strokeWidth="2"
        />
        {vertices.map(([x, y], i) => (
          <circle
            key={i}
            data-i={i}
            cx={x}
            cy={y}
            r="4"
            fill="white"
            stroke="#222"
            style={{ cursor: "move" }}
          />
        ))}
      </svg>
      <div className="row">
        <label>
          <input
            type="checkbox"
            checked={snap}
            onChange={(e) => grid(e.target.checked)}
          />{" "}
          Snap
        </label>
        <label>
          <input
            type="checkbox"
            checked={outline}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Outline
        </label>
        <button
          disabled={!vertices.length}
          onClick={() => set(vertices.slice(0, -1))}
        >
          Undo point
        </button>
      </div>
      <button
        className="primary"
        disabled={!valid}
        onClick={() =>
          place(
            item("polygon", 0, 0, w, h, {
              color,
              points,
              outline,
              name: "Custom shape",
            }),
          )
        }
      >
        Add shape
      </button>
    </>
  );
}
