import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/runtime", { recursive: true });
for (const src of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
  "onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
])
  copyFileSync("node_modules/" + src, "public/runtime/" + src.split("/").pop());
