import { useState, useEffect, useRef, useCallback } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import * as pdfjsLib from "pdfjs-dist";

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

interface PdfPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileUrl: string | null;
  fileName: string;
}

export function PdfPreviewDialog({ open, onOpenChange, fileUrl, fileName }: PdfPreviewDialogProps) {
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);

  useEffect(() => {
    if (!open || !fileUrl) return;
    setLoading(true);
    setError(null);
    setPageNumber(1);
    setNumPages(0);

    const loadPdf = async () => {
      try {
        const doc = await pdfjsLib.getDocument(fileUrl).promise;
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (e) {
        console.error("PDF load error:", e);
        setError("Failed to load PDF.");
        setLoading(false);
      }
    };
    loadPdf();

    return () => {
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [open, fileUrl]);

  const renderPage = useCallback(async () => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!doc || !canvas || !container || pageNumber < 1 || pageNumber > numPages) return;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    try {
      const page = await doc.getPage(pageNumber);
      // Fit page to container
      const containerWidth = container.clientWidth - 80; // leave room for arrows
      const containerHeight = container.clientHeight - 16;
      const unscaledViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(
        containerWidth / unscaledViewport.width,
        containerHeight / unscaledViewport.height
      );
      const viewport = page.getViewport({ scale });
      const ctx = canvas.getContext("2d")!;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = viewport.width * dpr;
      canvas.height = viewport.height * dpr;
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const task = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      await task.promise;
      renderTaskRef.current = null;
    } catch (e: any) {
      if (e?.name !== "RenderingCancelledException") {
        console.error("Render error:", e);
      }
    }
  }, [pageNumber, numPages]);

  useEffect(() => {
    if (numPages > 0) renderPage();
  }, [renderPage, numPages]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-5xl h-[85vh] sm:h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <VisuallyHidden><DialogTitle>PDF Preview</DialogTitle></VisuallyHidden>

        <div ref={containerRef} className="flex-1 relative flex items-center justify-center bg-muted/20 overflow-hidden">
          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading PDF...</span>
            </div>
          )}
          {error && <div className="text-sm text-destructive">{error}</div>}
          {!loading && !error && numPages > 0 && (
            <>
              {/* Left arrow */}
              {pageNumber > 1 && (
                <Button
                  variant="secondary"
                  size="icon"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full shadow-md opacity-80 hover:opacity-100"
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
              )}

              <canvas ref={canvasRef} />

              {/* Right arrow */}
              {pageNumber < numPages && (
                <Button
                  variant="secondary"
                  size="icon"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full shadow-md opacity-80 hover:opacity-100"
                  onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              )}

              {/* Page indicator */}
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs text-muted-foreground bg-background/80 px-3 py-1 rounded-full backdrop-blur-sm">
                {pageNumber} / {numPages}
              </span>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
