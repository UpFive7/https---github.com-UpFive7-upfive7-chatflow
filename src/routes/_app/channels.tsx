import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getChannelQr, getChannelStatus, logoutChannel } from "@/lib/channels.functions";
import { QrCode, LogOut, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/_app/channels")({ component: ChannelsPage });

type Channel = {
  id: string;
  name: string;
  worker_url: string | null;
  worker_token: string | null;
  status: "disconnected" | "connecting" | "connected";
  phone_number: string | null;
};

function ChannelsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [qrFor, setQrFor] = useState<Channel | null>(null);

  const { data } = useQuery({
    queryKey: ["channels"],
    queryFn: async (): Promise<Channel[]> => {
      const { data, error } = await supabase.from("channels").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Channel[];
    },
  });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { data: profile } = await supabase.from("profiles").select("company_id").maybeSingle();
    if (!profile) return toast.error("Perfil não encontrado");
    const { error } = await supabase.from("channels").insert({
      company_id: profile.company_id,
      name,
      worker_url: url,
      worker_token: token,
    });
    if (error) return toast.error(error.message);
    toast.success("Canal criado. Configure o worker no VPS com este CHANNEL_ID e WORKER_TOKEN.");
    setName(""); setUrl(""); setToken("");
    qc.invalidateQueries({ queryKey: ["channels"] });
  }

  async function remove(id: string) {
    if (!confirm("Remover canal?")) return;
    const { error } = await supabase.from("channels").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["channels"] });
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">Canais WhatsApp</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Novo canal</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={create} className="space-y-3">
              <div className="space-y-1"><Label>Nome</Label><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Atendimento Principal" /></div>
              <div className="space-y-1"><Label>URL do worker (VPS)</Label><Input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://wa.meudominio.com" /></div>
              <div className="space-y-1">
                <Label>Worker Token (HMAC)</Label>
                <Input required value={token} onChange={(e) => setToken(e.target.value)} placeholder="cole o mesmo WORKER_TOKEN que vai no .env do worker" />
                <p className="text-xs text-muted-foreground">Gere com <code>openssl rand -hex 32</code> — esse token autentica o Lovable ↔ worker e assina os webhooks recebidos.</p>
              </div>
              <Button type="submit">Adicionar canal</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Canais existentes</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {(data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum canal ainda.</p>}
            {(data ?? []).map((c) => (
              <div key={c.id} className="rounded border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="mt-1 truncate text-xs text-muted-foreground">{c.worker_url}</div>
                    {c.phone_number && <div className="text-xs">📱 {c.phone_number}</div>}
                    <div className="mt-1 font-mono text-[10px] text-muted-foreground">ID: {c.id}</div>
                  </div>
                  <Badge variant={c.status === "connected" ? "default" : c.status === "connecting" ? "secondary" : "outline"}>
                    {c.status}
                  </Badge>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => setQrFor(c)}>
                    <QrCode className="mr-1 h-4 w-4" /> Conectar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => remove(c.id)}>Remover</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!qrFor} onOpenChange={(o) => !o && setQrFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Conectar {qrFor?.name}</DialogTitle></DialogHeader>
          {qrFor && <QrPanel channel={qrFor} onClose={() => setQrFor(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QrPanel({ channel, onClose }: { channel: Channel; onClose: () => void }) {
  const fetchQr = useServerFn(getChannelQr);
  const fetchStatus = useServerFn(getChannelStatus);
  const doLogout = useServerFn(logoutChannel);
  const qc = useQueryClient();
  const [qr, setQr] = useState<string | null>(null);
  const [status, setStatus] = useState<string>(channel.status);
  const [err, setErr] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(channel.phone_number);

  useEffect(() => {
    let cancelled = false;
    async function tick() {
      try {
        const s = await fetchStatus({ data: { channelId: channel.id } });
        if (cancelled) return;
        if (!s.ok) { setErr(s.error ?? "erro"); return; }
        setStatus(s.status); setPhone(s.phoneNumber); setErr(null);
        qc.invalidateQueries({ queryKey: ["channels"] });
        if (s.status === "qr" || s.status === "disconnected") {
          const q = await fetchQr({ data: { channelId: channel.id } });
          if (!cancelled && q.ok) setQr(q.qr);
        } else {
          setQr(null);
        }
      } catch (e) { if (!cancelled) setErr((e as Error).message); }
    }
    tick();
    const iv = setInterval(tick, 3000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [channel.id, fetchQr, fetchStatus, qc]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge variant={status === "connected" ? "default" : "secondary"}>{status}</Badge>
        {phone && <span className="text-sm">📱 {phone}</span>}
      </div>
      {err && <p className="rounded bg-destructive/10 p-2 text-xs text-destructive">Worker: {err}</p>}
      {status === "connected" ? (
        <div className="space-y-3 text-center">
          <p className="text-sm">Conectado com sucesso.</p>
          <Button variant="destructive" size="sm" onClick={async () => {
            await doLogout({ data: { channelId: channel.id } });
            toast.success("Desconectado");
            qc.invalidateQueries({ queryKey: ["channels"] });
            onClose();
          }}>
            <LogOut className="mr-1 h-4 w-4" /> Desconectar
          </Button>
        </div>
      ) : qr ? (
        <div className="flex flex-col items-center gap-2">
          <img src={qr} alt="QR Code" className="h-64 w-64" />
          <p className="text-xs text-muted-foreground">Abra WhatsApp → Aparelhos conectados → Conectar aparelho</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin" />
          <p className="text-sm">Aguardando QR do worker…</p>
        </div>
      )}
    </div>
  );
}
