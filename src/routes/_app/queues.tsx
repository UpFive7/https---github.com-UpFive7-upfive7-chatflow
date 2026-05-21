import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/_app/queues")({ component: QueuesPage });

function QueuesPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");

  const { data } = useQuery({
    queryKey: ["queues"],
    queryFn: async () => {
      const { data, error } = await supabase.from("queues").select("*").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { data: profile } = await supabase.from("profiles").select("company_id").maybeSingle();
    if (!profile) return;
    const { error } = await supabase.from("queues").insert({ company_id: profile.company_id, name, color });
    if (error) return toast.error(error.message);
    setName(""); qc.invalidateQueries({ queryKey: ["queues"] });
  }
  async function remove(id: string) {
    if (!confirm("Remover fila?")) return;
    await supabase.from("queues").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["queues"] });
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">Filas</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Nova fila</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={create} className="flex gap-2">
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Vendas" />
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 rounded border" />
              <Button type="submit">Adicionar</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Existentes</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhuma fila ainda.</p>}
            {(data ?? []).map((q) => (
              <div key={q.id} className="flex items-center justify-between rounded border p-2">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded" style={{ background: q.color ?? undefined }} />
                  <span>{q.name}</span>
                </div>
                <Button size="icon" variant="ghost" onClick={() => remove(q.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
