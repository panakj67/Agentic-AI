import { useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Upload, FileText, Search, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

export default function KnowledgePage() {
  const { user } = useAuth();
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; imagekitFileId: string | null; storagePath: string | null } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("documents").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setDocuments(data || []);
      setLoading(false);
    });
  }, [user]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { toast.error("Not authenticated"); setUploading(false); return; }

    // Upload to ImageKit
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

    if (!resp.ok) { toast.error("Upload failed"); setUploading(false); return; }
    const ikResult = await resp.json();

    const ext = file.name.split(".").pop()?.toUpperCase() || "FILE";
    const { data, error } = await (supabase as any).from("documents").insert({
      user_id: user.id,
      name: file.name,
      file_type: ext,
      file_size: file.size,
      storage_path: null,
      imagekit_file_id: ikResult.fileId,
      imagekit_url: ikResult.url,
      status: "ready",
    }).select().single();

    if (error) { toast.error("Failed to save document record"); }
    else { setDocuments((prev) => [data, ...prev]); toast.success("Document uploaded"); }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const deleteDoc = async (id: string, imagekitFileId: string | null, storagePath: string | null) => {
    setDeleting(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (imagekitFileId && session) {
      await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/imagekit-delete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ fileId: imagekitFileId }),
      });
    }
    if (storagePath) await supabase.storage.from("documents").remove([storagePath]);
    await supabase.from("documents").delete().eq("id", id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setDeleting(false);
    setDeleteTarget(null);
    toast.success("Document deleted");
  };

  const filtered = documents.filter((d) => d.name.toLowerCase().includes(search.toLowerCase()));

  const formatSize = (bytes: number | null) => {
    if (!bytes) return "—";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  return (
    <DashboardLayout title="Knowledge Base" subtitle="Upload and query your documents">
      <input ref={fileRef} type="file" accept=".pdf,.csv,.txt" className="hidden" onChange={handleUpload} />
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
        <div className="relative w-full sm:w-auto">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search documents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9 pr-4 bg-background border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring w-full sm:w-64"
          />
        </div>
        <Button variant="agent" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading} className="shrink-0">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {uploading ? "Uploading..." : "Upload Document"}
        </Button>
      </div>

      <div
        className="border-2 border-dashed rounded-xl p-8 text-center mb-6 bg-card hover:border-agent-blue/50 transition-colors cursor-pointer"
        onClick={() => fileRef.current?.click()}
      >
        <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
        <p className="text-sm font-medium text-foreground">Drop files here or click to upload</p>
        <p className="text-xs text-muted-foreground mt-1">PDF, CSV, TXT up to 20MB</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground"><p>No documents yet.</p></div>
      ) : (
        <div className="bg-card border rounded-xl overflow-hidden">
          <div className="hidden md:grid grid-cols-[1fr_80px_100px_120px_40px] gap-4 px-4 py-3 border-b text-xs font-medium text-muted-foreground">
            <span>Name</span><span>Type</span><span>Size</span><span>Uploaded</span><span />
          </div>
          {filtered.map((doc) => (
            <div key={doc.id} className="flex flex-col md:grid md:grid-cols-[1fr_80px_100px_120px_40px] gap-1 md:gap-4 px-4 py-3 border-b last:border-0 md:items-center hover:bg-accent/30 transition-colors animate-fade-in">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-agent-blue shrink-0" />
                <span className="text-sm text-foreground truncate">{doc.name}</span>
              </div>
              <div className="flex items-center gap-3 md:contents text-xs text-muted-foreground pl-6 md:pl-0">
                <span>{doc.file_type}</span>
                <span>{formatSize(doc.file_size)}</span>
                <span>{new Date(doc.created_at).toLocaleDateString()}</span>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive self-end md:self-auto" onClick={() => setDeleteTarget({ id: doc.id, imagekitFileId: doc.imagekit_file_id, storagePath: doc.storage_path })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDeleteDialog
        open={!!deleteTarget}
        title="Delete this document?"
        description={
          deleteTarget
            ? <>You're about to delete{" "}<span className="font-semibold text-foreground/90">{(() => { const t = documents.find(d => d.id === deleteTarget.id)?.name || ""; return t.length > 32 ? `${t.slice(0, 32)}…` : t; })()}</span>. This action is permanent and cannot be undone.</>
            : ""
        }
        confirmLabel="Delete Document"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { if (deleteTarget) deleteDoc(deleteTarget.id, deleteTarget.imagekitFileId, deleteTarget.storagePath); }}
      />
    </DashboardLayout>
  );
}
