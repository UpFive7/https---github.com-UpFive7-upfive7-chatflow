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
import {
  createChannel,
  deleteChannel,
  getChannelQr,
  getChannelStatus,
  logoutChannel,
} from "@/lib/channels.functions";
import { QrCode, LogOut, RefreshCw } from "lucide-react";
import { ChannelProfileDialog } from "@/components/channel-profile-dialog";

export const Route = createFileRoute("/_app/channels")({ component: ChannelsPage });

type Channel = {
  id: string;
  name: string;
  evolution_instance: string | null;
  status: "disconnected" | "connecting" | "connected";
  phone_number: string | null;
};

function ChannelsPage() {
  const qc = useQueryClient();
  const create = useServerFn(createChannel);
  const remove = useServerFn(deleteChannel);
  const [name, setName] = useState("");
  const [instance, setInstance] = useState("");
  const [creating, setCreating] = useState(false);
  const [qrFor, setQrFor] = useState<Channel | null>(null);

  const { data } = useQuery({
    queryKey: ["channels"],
    queryFn: async (): Promise<Channel[]> => {
      const { data, error } = await supabase
        .from("channels")
        .select("id, name, evolution_instance, status, phone_number")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Channel[];
    },
  });

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const r = await create({ data: { name, instance: instance || undefined } });
      if (!r.ok) return toast.error(r.error);
      toast.success(`Canal criado (instância: ${r.instance})`);
      setName(""); setInstance("");
      const refreshed = await qc.fetchQuery({
        queryKey: ["channels"],
        queryFn: async (): Promise<Channel[]> => {
          const { data, error } = await supabase
            .from("channels")
            .select("id, name, evolution_instance, status, phone_number")
            .order("created_at", { ascending: false });
          if (error) throw error;
          return (data ?? []) as Channel[];
        },
      });
      const created = refreshed.find((channel) => channel.id === r.channelId);
      if (created) setQrFor(created);
    } finally { setCreating(false); }
  }

  async function onDelete(id: string) {
    if (!confirm("Remover canal e excluir a instância na Evolution?")) return;
    const r = await remove({ data: { channelId: id } });
    if (!r.ok) return toast.error(r.error ?? "Falha");
    toast.success("Canal removido");
    qc.invalidateQueries({ queryKey: ["channels"] });
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">Canais WhatsApp</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Novo canal</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={onCreate} className="space-y-3">
              <div className="space-y-1">
                <Label>Nome</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Atendimento Principal" />
              </div>
              <div className="space-y-1">
                <Label>Nome da instância <span className="text-xs text-muted-foreground">(opcional)</span></Label>
                <Input value={instance} onChange={(e) => setInstance(e.target.value)} placeholder="atendimento-01 (gerado automaticamente se vazio)" pattern="[a-zA-Z0-9_-]+" />
                <p className="text-xs text-muted-foreground">Letras, números, hífen e underline. Será criada na sua Evolution API.</p>
              </div>
              <Button type="submit" disabled={creating}>
                {creating ? "Criando..." : "Adicionar canal"}
              </Button>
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
                    <div className="mt-1 truncate text-xs text-muted-foreground">instância: {c.evolution_instance}</div>
                    {c.phone_number && <div className="text-xs">📱 {c.phone_number}</div>}
                  </div>
                  <Badge variant={c.status === "connected" ? "default" : c.status === "connecting" ? "secondary" : "outline"}>
                    {c.status}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setQrFor(c)}>
                    <QrCode className="mr-1 h-4 w-4" /> Conectar
                  </Button>
                  {c.status === "connected" && <ChannelProfileDialog channelId={c.id} channelName={c.name} />}
                  <Button size="sm" variant="outline" onClick={() => onDelete(c.id)}>Remover</Button>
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

  useEffect(() => {
    let cancelled = false;
    let gotQrOnce = false;

    async function tick() {
      try {
        const s = await fetchStatus({ data: { channelId: channel.id } });
        if (cancelled) return;
        if (!s.ok) { setErr(s.error ?? "erro"); return; }
        setStatus(s.status); setErr(null);
        qc.invalidateQueries({ queryKey: ["channels"] });
        if (s.status !== "connected") {
          const q = await fetchQr({ data: { channelId: channel.id } });
          if (cancelled) return;
          if (!q.ok) { setErr(q.error ?? "QR não retornado pela Evolution"); return; }
          if (q.qr) { setQr(q.qr); gotQrOnce = true; }
          else if (!gotQrOnce) setErr("A Evolution respondeu, mas ainda não retornou QR Code. Tentando novamente…");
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
        <span className="text-xs text-muted-foreground">{channel.evolution_instance}</span>
      </div>
      {err && <p className="rounded bg-destructive/10 p-2 text-xs text-destructive">Evolution: {err}</p>}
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
          <p className="text-sm">Solicitando QR à Evolution…</p>
        </div>
      )}
    </div>
  );
}
