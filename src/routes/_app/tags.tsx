import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/_app/tags")({ component: TagsPage });

function TagsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6b7280");

  const { data } = useQuery({
    queryKey: ["tags"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tags").select("*").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const { data: profile } = await supabase.from("profiles").select("company_id").maybeSingle();
    if (!profile) return;
    const { error } = await supabase.from("tags").insert({ company_id: profile.company_id, name, color });
    if (error) return toast.error(error.message);
    setName(""); qc.invalidateQueries({ queryKey: ["tags"] });
  }
  async function remove(id: string) {
    if (!confirm("Remover tag?")) return;
    await supabase.from("tags").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["tags"] });
  }

  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-semibold">Tags</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Nova tag</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={create} className="flex gap-2">
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="VIP" />
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 rounded border" />
              <Button type="submit">Adicionar</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Existentes</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhuma tag ainda.</p>}
            {(data ?? []).map((t) => (
              <Badge key={t.id} className="gap-1 pr-1" style={{ background: t.color ?? undefined, color: "#fff" }}>
                {t.name}
                <button onClick={() => remove(t.id)} className="ml-1 rounded p-0.5 hover:bg-black/20">
                  <Trash2 className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
