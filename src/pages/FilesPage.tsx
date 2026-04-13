import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Upload, FileText, FileSpreadsheet, File, Eye, Loader2, Trash2, MessageSquare } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { DocumentQADialog } from "@/components/DocumentQADialog";
import { PdfPreviewDialog } from "@/components/PdfPreviewDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

const typeIcons: Record<string, typeof File> = { CSV: FileSpreadsheet, PDF: FileText, TXT: File };

async function uploadToImageKit(file: File, session: any): Promise<{ fileId: string; url: string } | null> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("fileName", file.name);

  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/imagekit-upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: formData,
  });

  if (!resp.ok) return null;
  return resp.json();
}

async function deleteFromImageKit(fileId: string, session: any): Promise<boolean> {
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/imagekit-delete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ fileId }),
  });
  return resp.ok;
}

export default function FilesPage() {
  const { user } = useAuth();
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [qaDoc, setQaDoc] = useState<any | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState("");
  const [previewType, setPreviewType] = useState<"PDF" | "TEXT">("TEXT");
  const [previewLoading, setPreviewLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; imagekitFileId: string | null; storagePath: string | null } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("documents").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setFiles(data || []);
      setLoading(false);
    });
  }, [user]);

  const extractText = async (documentId: string) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    try {
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-text`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ documentId }),
      });
      if (resp.ok) {
        setFiles((prev) => prev.map((f) => (f.id === documentId ? { ...f, status: "analyzed" } : f)));
        toast.success("Document analyzed and ready for Q&A");
      } else {
        setFiles((prev) => prev.map((f) => (f.id === documentId ? { ...f, status: "ready" } : f)));
        toast.error("Text extraction failed");
      }
    } catch {
      setFiles((prev) => prev.map((f) => (f.id === documentId ? { ...f, status: "ready" } : f)));
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { toast.error("Not authenticated"); setUploading(false); return; }

    // Upload to ImageKit
    const ikResult = await uploadToImageKit(file, session);
    if (!ikResult) { toast.error("Upload failed"); setUploading(false); return; }

    const ext = file.name.split(".").pop()?.toUpperCase() || "FILE";
    const { data, error } = await (supabase as any).from("documents").insert({
      user_id: user.id,
      name: file.name,
      file_type: ext,
      file_size: file.size,
      storage_path: null,
      imagekit_file_id: ikResult.fileId,
      imagekit_url: ikResult.url,
      status: "processing",
    }).select().single();

    if (error) { toast.error("Failed to save"); }
    else {
      setFiles((prev) => [data, ...prev]);
      toast.success("Uploaded — analyzing...");
      extractText(data.id);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const deleteFile = async (id: string, imagekitFileId: string | null, storagePath: string | null) => {
    setDeleting(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (imagekitFileId && session) {
      await deleteFromImageKit(imagekitFileId, session);
    }
    if (storagePath) {
      await supabase.storage.from("documents").remove([storagePath]);
    }
    await supabase.from("documents").delete().eq("id", id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setDeleting(false);
    setDeleteTarget(null);
    toast.success("File deleted");
  };

  const formatSize = (bytes: number | null) => {
    if (!bytes) return "—";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  return (
    <DashboardLayout title="Files" subtitle="Upload and analyze documents">
      <input ref={fileRef} type="file" accept=".pdf,.csv,.txt" className="hidden" onChange={handleUpload} />
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-muted-foreground">{files.length} files uploaded</p>
        <Button variant="agent" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          Upload File
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : files.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground"><p>No files yet.</p></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {files.map((file) => {
            const Icon = typeIcons[file.file_type] || File;
            return (
              <div key={file.id} className="bg-card border rounded-xl p-4 animate-fade-in group overflow-hidden">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5 text-agent-blue" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">
                      {file.file_type} • {formatSize(file.file_size)} • {new Date(file.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className={`text-xs font-medium px-2 py-1 rounded-full shrink-0 whitespace-nowrap ${
                    file.status === "analyzed" ? "bg-agent-green/10 text-agent-green"
                    : file.status === "processing" ? "bg-agent-amber/10 text-agent-amber"
                    : "bg-accent text-muted-foreground"
                  }`}>
                    {file.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    disabled={file.status === "processing"}
                    onClick={() => setQaDoc(file)}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span className="truncate">{file.status === "analyzed" ? "Chat" : "Analyze & Chat"}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs"
                    disabled={!file.storage_path && !file.imagekit_url}
                    onClick={async () => {
                      setPreviewLoading(true);
                      setPreviewName(file.name);
                      if (previewUrl) URL.revokeObjectURL(previewUrl);
                      setPreviewUrl(null);
                      setPreviewText(null);

                      if (file.imagekit_url) {
                        if (file.file_type === "PDF") {
                          setPreviewType("PDF");
                          try {
                            const resp = await fetch(file.imagekit_url);
                            const blob = await resp.blob();
                            setPreviewUrl(URL.createObjectURL(blob));
                          } catch {
                            toast.error("Failed to load PDF preview");
                            setPreviewLoading(false);
                            return;
                          }
                        } else {
                          setPreviewType("TEXT");
                          try {
                            const resp = await fetch(file.imagekit_url);
                            setPreviewText(await resp.text());
                          } catch {
                            toast.error("Failed to load preview");
                            setPreviewLoading(false);
                            return;
                          }
                        }
                      } else if (file.storage_path) {
                        const { data } = await supabase.storage.from("documents").download(file.storage_path);
                        if (!data) {
                          toast.error("Failed to download file");
                          setPreviewLoading(false);
                          return;
                        }
                        if (file.file_type === "PDF") {
                          setPreviewType("PDF");
                          const blob = new Blob([data], { type: "application/pdf" });
                          setPreviewUrl(URL.createObjectURL(blob));
                        } else {
                          setPreviewType("TEXT");
                          setPreviewText(await data.text());
                        }
                      }
                      setPreviewOpen(true);
                      setPreviewLoading(false);
                    }}
                  >
                    {previewLoading && previewName === file.name ? <Loader2 className="h-3 w-3 animate-spin" /> : <Eye className="h-3 w-3" />} Preview
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive sm:opacity-0 sm:group-hover:opacity-100" onClick={() => setDeleteTarget({ id: file.id, imagekitFileId: file.imagekit_file_id, storagePath: file.storage_path })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DocumentQADialog
        open={!!qaDoc}
        onOpenChange={(open) => { if (!open) setQaDoc(null); }}
        document={qaDoc}
      />

      <PdfPreviewDialog
        open={previewOpen && previewType === "PDF"}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewOpen(false);
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }
        }}
        fileUrl={previewUrl}
        fileName={previewName}
      />

      <Dialog open={previewOpen && previewType === "TEXT"} onOpenChange={(open) => {
        if (!open) {
          setPreviewOpen(false);
          setPreviewText(null);
        }
      }}>
        <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-4 py-3 border-b shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" />
              {previewName}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto p-4">
            <pre className="text-sm text-foreground whitespace-pre-wrap">{previewText || "No preview available."}</pre>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDeleteDialog
        open={!!deleteTarget}
        title="Delete this file?"
        description={
          deleteTarget
            ? <>You're about to delete{" "}<span className="font-semibold text-foreground/90">{(() => { const t = files.find(f => f.id === deleteTarget.id)?.name || ""; return t.length > 32 ? `${t.slice(0, 32)}…` : t; })()}</span>. This action is permanent and cannot be undone.</>
            : ""
        }
        confirmLabel="Delete File"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { if (deleteTarget) deleteFile(deleteTarget.id, deleteTarget.imagekitFileId, deleteTarget.storagePath); }}
      />
    </DashboardLayout>
  );
}
