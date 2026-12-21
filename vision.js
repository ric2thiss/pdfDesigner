import { txt } from "./model";
export async function recognize(src, w, report) {
  const { createWorker } = await import("tesseract.js");
  const root = location.origin + "/runtime/";
  const worker = await createWorker("eng", 1, {
    workerPath: root + "worker.min.js",
    corePath: root + "tesseract-core-lstm.wasm.js",
    langPath: root.slice(0, -1),
    workerBlobURL: false,
    cacheMethod: "none",
    logger: (m) => {
      if (m.status === "recognizing text")
        report("Reading English text · " + Math.round(m.progress * 100) + "%");
    },
  });
  try {
    const im = new Image();
    im.src = src;
    await im.decode();
    const k = w / im.width;
    const { data } = await worker.recognize(
      im,
      {},
      { blocks: true, text: true },
    );
    const items = [];
    for (const block of data.blocks || [])
      for (const para of block.paragraphs) {
        const { x0, y0, x1, y1 } = para.bbox,
          lines = para.lines.filter((l) => l.text.trim());
        if (!lines.length) continue;
        const size = Math.max(
          5,
          Math.min(
            ((y1 - y0) * k) / lines.length,
            Math.max(...lines.map((l) => l.bbox.y1 - l.bbox.y0)) * k * 1.16,
          ),
        );
        items.push(
          txt(
            lines.map((l) => l.text.trim()).join(" "),
            y0 * k,
            size,
            x0 * k,
            Math.min(w - x0 * k, (x1 - x0) * k * 1.15 + 6),
            { font: "Arial", h: (y1 - y0) * k + 5, flow: true },
          ),
        );
      }
    if (!items.length) throw Error("No English text detected.");
    return items;
  } finally {
    await worker.terminate();
  }
}

let session;
export async function cutout(src, paper) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas"),
    ctx = c.getContext("2d", { willReadFrequently: true });
  c.width = img.width;
  c.height = img.height;
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, c.width, c.height),
    d = pixels.data;
  if (paper) {
    for (let i = 0; i < d.length; i += 4) {
      const alpha = Math.min(
        1,
        Math.max(0, (240 - Math.min(d[i], d[i + 1], d[i + 2])) / 220),
      );
      for (let j = 0; j < 3; j++)
        d[i + j] = 255 - (255 - d[i + j]) / Math.max(alpha, 0.01);
      d[i + 3] *= alpha;
    }
  } else {
    const ort = await import("onnxruntime-web/wasm");
    if (!session) {
      ort.env.wasm.wasmPaths = location.origin + "/runtime/";
      ort.env.wasm.numThreads = 1;
      session = await ort.InferenceSession.create("/u2netp.onnx", {
        executionProviders: ["wasm"],
      });
    }
    const n = 320,
      N = n * n;
    const m = document.createElement("canvas");
    m.width = m.height = n;
    const mc = m.getContext("2d");
    mc.drawImage(img, 0, 0, n, n);
    const input = mc.getImageData(0, 0, n, n),
      tensor = new Float32Array(N * 3);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < N; i++)
        tensor[j * N + i] =
          (input.data[i * 4 + j] / 255 - [0.485, 0.456, 0.406][j]) /
          [0.229, 0.224, 0.225][j];
    const result = await session.run({
      [session.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, n, n]),
    });
    const mask = result[session.outputNames[0]].data;
    let min = 1,
      max = 0;
    for (let x of mask) {
      min = Math.min(x, min);
      max = Math.max(x, max);
    }
    if (max - min < 0.05) throw Error("No subject detected");
    for (let i = 0; i < N; i++) {
      input.data[i * 4 + 3] = (255 * (mask[i] - min)) / (max - min);
    }
    mc.putImageData(input, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(m, 0, 0, c.width, c.height);
    const alpha = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) d[i] *= alpha[i] / 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return c.toDataURL();
}
