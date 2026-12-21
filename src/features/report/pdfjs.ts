import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;

/** A rendered report opened for the preview to draw, page by page, until it is closed. */
export interface OpenPdf {
  doc: PDFDocumentProxy;
  close: () => void;
}

export async function openPdf(blob: Blob): Promise<OpenPdf> {
  const task = getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const doc = await task.promise;
  return { doc, close: () => void task.destroy() };
}
