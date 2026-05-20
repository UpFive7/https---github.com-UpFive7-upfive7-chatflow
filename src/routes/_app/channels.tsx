import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/channels")({ component: ChannelsPage });

function ChannelsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");

  const { data } = useQuery({
    queryKey: ["channels"],
    queryFn: async () => {
      const { data, error } = await supabase.from("channels").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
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
    toast.success("Canal criado");
    setName(""); setUrl(""); setToken("");
    qc.invalidateQueries({ queryKey: ["channels"] });
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">Canais WhatsApp</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Novo canal</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={create} className="space-y-3">
              <div className="space-y-1"><Label>Nome</Label><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Atendimento Principal" /></div>
              <div className="space-y-1"><Label>URL do worker (VPS)</Label><Input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://wa.meudominio.com" /></div>
              <div className="space-y-1"><Label>Token compartilhado (HMAC)</Label><Input required value={token} onChange={(e) => setToken(e.target.value)} placeholder="cole o WORKER_TOKEN do .env do worker" /></div>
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
                <div className="flex items-center justify-between">
                  <div className="font-medium">{c.name}</div>
                  <Badge variant={c.status === "connected" ? "default" : "secondary"}>{c.status}</Badge>
                </div>
                <div className="mt-1 truncate text-xs text-muted-foreground">{c.worker_url}</div>
                {c.phone_number && <div className="text-xs">📱 {c.phone_number}</div>}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
