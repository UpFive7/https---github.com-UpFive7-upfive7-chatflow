import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { checkWhatsappNumbers } from "@/lib/profile.functions";

export const Route = createFileRoute("/_app/contacts")({ component: ContactsPage });

function ContactsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["contacts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contacts")
        .select("id,name,phone,wa_id,created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Contatos</h1>
      <VerifyNumbersCard />
      <Card>
        <CardHeader><CardTitle>Lista</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground">Carregando...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Telefone</TableHead>
                  <TableHead>WhatsApp ID</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.name || "—"}</TableCell>
                    <TableCell>{c.phone || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{c.wa_id}</TableCell>
                  </TableRow>
                ))}
                {(data ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      Nenhum contato ainda.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function VerifyNumbersCard() {
  const { data: channels = [] } = useQuery({
    queryKey: ["channels", "connected"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("channels").select("id,name,status").eq("status", "connected");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [channelId, setChannelId] = useState<string>("");
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Array<{ number: string; exists: boolean; jid?: string }>>([]);

  async function run() {
    if (!channelId) return toast.error("Selecione um canal conectado");
    const numbers = raw.split(/[\s,;\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 50);
    if (!numbers.length) return toast.error("Informe ao menos um número");
    setBusy(true);
    try {
      const r = await checkWhatsappNumbers({ data: { channelId, numbers } });
      if (!r.ok) throw new Error(r.error);
      const arr = (r.results as any[]) ?? [];
      setResults(arr.map((x) => ({
        number: x.number ?? x.query ?? "",
        exists: !!(x.exists ?? x.numberExists),
        jid: x.jid ?? x.wuid,
      })));
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <CardHeader><CardTitle>Verificar números no WhatsApp</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr_auto]">
          <div className="space-y-1">
            <Label className="text-xs">Canal</Label>
            <Select value={channelId} onValueChange={setChannelId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {channels.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Números (separe por vírgula/linha, máx 50)</Label>
            <Input value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="5511999999999, 5511888888888" />
          </div>
          <div className="flex items-end">
            <Button onClick={run} disabled={busy}>{busy ? "Verificando..." : "Verificar"}</Button>
          </div>
        </div>
        {results.length > 0 && (
          <div className="divide-y rounded border">
            {results.map((r, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-mono">{r.number}</span>
                {r.exists ? (
                  <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" /> No WhatsApp</Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1"><XCircle className="h-3 w-3" /> Não encontrado</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
