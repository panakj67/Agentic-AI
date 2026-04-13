import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { User, Mail, Loader2, LogOut, CheckCircle2, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(false);
  const [gmailEmail, setGmailEmail] = useState<string | null>(null);
  const [gmailLoading, setGmailLoading] = useState(true);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [showDisconnect, setShowDisconnect] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("*").eq("user_id", user.id).single().then(({ data }) => {
      if (data) setDisplayName(data.display_name || "");
      setLoading(false);
    });
    // Check Gmail connection
    checkGmailConnection();
  }, [user]);

  const checkGmailConnection = async (): Promise<boolean> => {
    setGmailLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("gmail-api", {
        body: { action: "check_connection" },
      });

      if (error) {
        setGmailConnected(false);
        setGmailEmail(null);
        return false;
      }

      const connected = !!data?.connected;
      setGmailConnected(connected);
      setGmailEmail(data?.email ?? null);
      return connected;
    } catch {
      setGmailConnected(false);
      setGmailEmail(null);
      return false;
    } finally {
      setGmailLoading(false);
    }
  };

  const connectGmail = async () => {
    setConnectingGmail(true);
    try {
      const { data, error } = await supabase.functions.invoke("gmail-auth", {});
      if (error) throw error;
      if (data?.auth_url) {
        // Open in popup
        const popup = window.open(data.auth_url, "gmail-auth", "width=500,height=700,left=200,top=100");

        if (!popup) {
          toast.error("Popup blocked. Please allow popups and try again.");
          setConnectingGmail(false);
          return;
        }

        // Poll for popup close
        const interval = setInterval(async () => {
          if (popup.closed) {
            clearInterval(interval);
            const connected = await checkGmailConnection();
            setConnectingGmail(false);
            if (connected) {
              toast.success("Gmail connected successfully");
            } else {
              toast.error("Gmail connection failed. Check Google OAuth redirect URI and credentials.");
            }
          }
        }, 1000);
      }
    } catch (e) {
      toast.error("Failed to initiate Gmail connection");
      setConnectingGmail(false);
    }
  };

  const disconnectGmail = async () => {
    const { error } = await supabase.from("gmail_tokens").delete().eq("user_id", user!.id);
    if (error) {
      toast.error("Failed to disconnect Gmail");
    } else {
      setGmailConnected(false);
      setGmailEmail(null);
      toast.success("Gmail disconnected");
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ display_name: displayName }).eq("user_id", user.id);
    if (error) toast.error("Failed to save"); else toast.success("Profile updated");
    setSaving(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  if (loading) {
    return (
      <DashboardLayout title="Settings" subtitle="Configure your preferences">
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Settings" subtitle="Configure your preferences">
      <div className="max-w-4xl space-y-6">
        <div className="relative overflow-hidden rounded-2xl border bg-card/80 p-6 sm:p-8 animate-fade-in">
          <div className="absolute -top-16 -right-20 h-40 w-40 rounded-full bg-agent-blue/20 blur-3xl" />
          <div className="absolute -bottom-24 left-6 h-44 w-44 rounded-full bg-agent-amber/15 blur-3xl" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-lg shadow-primary/20">
              <User className="h-7 w-7 text-primary-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Profile</p>
              <h2 className="text-xl sm:text-2xl font-semibold text-foreground mt-1 truncate">
                {displayName || "Your Profile"}
              </h2>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
            </div>
            <Button variant="agent" size="sm" onClick={saveProfile} disabled={saving} className="self-start sm:self-center">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6">
          <div className="space-y-6">
            <div className="bg-card border rounded-xl p-5 animate-fade-in">
              <div className="flex items-center gap-2 mb-4">
                <User className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold text-foreground">Profile Details</h3>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Display Name</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1 w-full h-9 px-3 bg-background border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Email</label>
                  <input
                    type="email"
                    value={user?.email || ""}
                    disabled
                    className="mt-1 w-full h-9 px-3 bg-background border rounded-lg text-sm text-muted-foreground"
                  />
                </div>
              </div>
            </div>

            {/* Gmail Integration */}
            <div className="bg-card border rounded-xl p-5 animate-fade-in">
              <div className="flex items-center gap-2 mb-4">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold text-foreground">Gmail Integration</h3>
              </div>
              {gmailLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking connection...
                </div>
              ) : gmailConnected ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-agent-green" />
                    <span className="text-foreground">Connected as <strong>{gmailEmail}</strong></span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    You can ask the AI to read, send, and reply to emails in the chat.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setShowDisconnect(true)} className="text-destructive">
                    <XCircle className="h-4 w-4" /> Disconnect Gmail
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Connect your Gmail account to let the AI agent read, send, and reply to emails on your behalf.
                  </p>
                  <Button variant="agent" size="sm" onClick={connectGmail} disabled={connectingGmail}>
                    {connectingGmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                    {connectingGmail ? "Connecting..." : "Connect Gmail"}
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-card border rounded-xl p-5 animate-fade-in">
              <h3 className="text-sm font-semibold text-foreground mb-2">Security</h3>
              <p className="text-xs text-muted-foreground mb-4">
                Manage authentication and account access.
              </p>
              <Button variant="outline" size="sm" onClick={handleSignOut} className="text-destructive">
                <LogOut className="h-4 w-4" /> Sign Out
              </Button>
            </div>
          </div>
        </div>
      </div>
      <ConfirmDeleteDialog
        open={showDisconnect}
        title="Disconnect Gmail?"
        description={<>You're about to disconnect{" "}<span className="font-semibold text-foreground/90">Gmail</span>. Your integration will be removed. You can reconnect it later.</>}
        confirmLabel="Disconnect"
        confirmClassName="bg-gradient-to-b from-[#d90d1b] via-[#b10612] to-[#5a0006] text-white hover:from-[#e31222] hover:via-[#c30b18] hover:to-[#6a0008]"
        onCancel={() => setShowDisconnect(false)}
        onConfirm={() => { disconnectGmail(); setShowDisconnect(false); }}
      />
    </DashboardLayout>
  );
}
