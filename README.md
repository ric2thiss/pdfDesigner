# Folio PDF Designer

A local-first React and Vite document editor. Requires Node.js 22.16+ and a current desktop browser.

## Run

- Install with `npm ci`. The postinstall script copies the OCR worker, English language data and ONNX runtime into public/runtime.
- Start development with `npm run dev`.
- Run `npm test` while the app is serving at http://localhost:5173/ with Chrome installed. Set FOLIO_URL to another local URL ending in a slash to test a preview build.
- Use `npm run build` to build dist for static hosting at the domain root. Deploy the whole directory including runtime and the ONNX model. Use HTTPS for file sharing. No backend or API keys are needed.

## Editing

- Import a PDF or a .folio project. Double-click text to edit, drag to move, and use Layers to arrange objects. Save an editable project from File before closing. PDF export reconstructs standard Latin text with PDF fonts. Rotated text, unsupported glyphs and artwork may be rasterized.
- PDF.js rebuilds text separately from graphics. Native fonts are approximated. Vector paths can be grouped as artwork. Complex clipping, forms, annotations, multi-column reading order and digital signatures are not preserved reliably. Legacy .folio files can still contain original page images. Do not use this editor for secure redaction.
- Use Text → Edit full document for continuous text editing and automatic pagination. This creates a single-column document and drops images and detailed formatting. Use Undo to restore the previous design.
- For scans, select English OCR when prompted. For an image, open Images → Image to text. Recognition replaces the source with paragraphs. Check results before using them.
- Use Images → Remove background for photos, or Seal → Upload seal → Remove white paper for scanned stamps. A graphic seal does not authenticate a document.
- Layout provides paper size, two-level header and footer templates, a quarter-inch grid, and centering. Hold Alt while dragging to bypass snapping. The keyboard button lists shortcuts.
- Email PDF prepares a file for the device share sheet. If sharing is unavailable, download the file and attach it manually in the opened email draft. PDF Editor opens Paperink separately without passing a file.

## Local processing

Documents stay in browser memory until downloaded or explicitly shared. Saved templates (including their contents) and preferences use local browser storage. The app loads workers, fonts and models from its own origin. It does not submit documents to a server.

Local assets include English data from Tesseract.js, Inter from Fontsource, the [U²-Net small model distributed by rembg](https://github.com/danielgatis/rembg/releases/tag/v0.0.0), and a [sample architecture photograph](https://images.unsplash.com/photo-1487958449943-2429e8be8625).

## Print and resume editing

Choose File → New document to set the paper size and orientation. Layout → Paper size changes existing pages. Use Ctrl + scroll over the workspace to zoom. Ctrl + S downloads a local .folio file. Open PDF / .folio restores the layers for further editing. Ctrl + P generates the PDF and previews every page before printing. Templates → Use this template can keep the current content, replace it, or create another page.

## Elements and appearance

Select an object, use Ctrl/Cmd+C (or X to cut), select the destination page, click a blank location and press Ctrl/Cmd+V. The toolbar also offers Copy and Paste. The element clipboard is local to the open editor tab. When editing text, the browser handles text selection and copying normally.

Elements → Custom shape creates a polygon by clicking corners in order. Drag corners to refine the outline, or undo the last point. Choose a paper preset or Custom in the Paper size dialog for dimensions in inches, millimeters or centimeters. Settings → Appearance switches between Light, Dark and Default (follow device).

## Multi-select and page views

Drag from blank paper across objects to select them. Shift-click to add or remove objects, or turn on Multi-select and tap individual objects. Drag a highlighted element to move the selection. Use Group to keep the objects together or Ungroup to edit them separately. Ctrl/Cmd+C and Ctrl/Cmd+V copy the selection between pages. Ctrl/Cmd+G groups a selection or toggles the grid when fewer than two items are selected. Ctrl/Cmd+Shift+G ungroups.

Show all pages beside the page counter enables continuous scrolling. Single page restores the default view at the active page. Selections belong to one page and groups are preserved in editable .folio files.
