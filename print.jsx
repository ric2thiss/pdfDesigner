import React, { useRef, useEffect, useState } from "react";
import { getDocument } from "pdfjs-dist";
export default function PrintPreview({ file, close, download }) {
  const area = useRef(),
    [ready, setReady] = useState(false),
    [message, status] = useState("Preparing preview…");
  useEffect(() => {
    let cancelled = false,
      task;
    async function preview() {
      const data = await file.arrayBuffer();
      if (cancelled) return;
      task = getDocument({ data, isEvalSupported: false });
      const doc = await task.promise;
      const css = document.createElement("style");
      area.current.replaceChildren(css);
      for (let n = 1; n <= doc.numPages; n++) {
        if (cancelled) return;
        status("Rendering page " + n + " of " + doc.numPages);
        const page = await doc.getPage(n);
        const { width, height } = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(2.5, 4000 / Math.max(width, height)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport })
          .promise;
        if (cancelled) return;
        canvas.setAttribute("aria-label", "Print page " + n);
        css.textContent +=
          "@page folio" +
          n +
          " {size:" +
          width +
          "pt " +
          height +
          "pt;margin:0} @media print{#print" +
          n +
          "{page:folio" +
          n +
          ";width:" +
          width +
          "pt;height:" +
          (height - 0.1) +
          "pt}}";
        canvas.id = "print" + n;
        area.current.append(canvas);
        page.cleanup();
      }
      setReady(true);
      status(doc.numPages + " page" + (doc.numPages === 1 ? "" : "s"));
    }
    preview().catch(() => {
      if (!cancelled) status("Preview failed. Download the PDF to print it.");
    });
    return () => {
      cancelled = true;
      task?.destroy();
    };
  }, [file]);
  return (
    <div className="printPreview" role="dialog" aria-label="Print preview">
      <div className="printBar">
        <strong>Print preview</strong>
        <span>{message}</span>
        <button onClick={download}>Download PDF</button>
        <button
          className="primary"
          disabled={!ready}
          onClick={() => window.print()}
        >
          Print
        </button>
        <button onClick={close}>Close</button>
      </div>
      <div ref={area} className="printPages" />
    </div>
  );
}
