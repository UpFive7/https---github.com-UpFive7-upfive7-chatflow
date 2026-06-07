import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/quick-replies")({ component: QuickRepliesPage });

type QR = { id: string; shortcut: string; content: string };

function QuickRepliesPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [shortcut, setShortcut] = useState("");
  const [content, setContent] = useState("");

  const { data: companyId } = useQuery({
    queryKey: ["my-company"],
    queryFn: async () => {
      const { data } = await supabase.rpc("current_company_id");
      return data as string | null;
    },
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["quick-replies"],
    queryFn: async (): Promise<QR[]> => {
      const { data, error } = await supabase
        .from("quick_replies")
        .select("id,shortcut,content")
        .order("shortcut");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function create() {
    if (!shortcut.trim() || !content.trim()) return;
    if (!companyId) return toast.error("Empresa não encontrada");
    const { error } = await supabase.from("quick_replies").insert({
      shortcut: shortcut.trim().replace(/^\//, ""),
      content: content.trim(),
      company_id: companyId,
    });
    if (error) return toast.error(error.message);
    toast.success("Resposta criada");
    setOpen(false);
    setShortcut("");
    setContent("");
    qc.invalidateQueries({ queryKey: ["quick-replies"] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("quick_replies").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["quick-replies"] });
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Respostas rápidas</h1>
          <p className="text-sm text-muted-foreground">
            Use <code className="rounded bg-muted px-1.5 py-0.5">/atalho</code> no chat para inserir a mensagem.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-primary shadow-elegant"><Plus className="h-4 w-4" /> Nova</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova resposta rápida</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium">Atalho</label>
                <Input placeholder="ola" value={shortcut} onChange={(e) => setShortcut(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium">Mensagem</label>
                <Textarea
                  placeholder="Olá! Tudo bem? Como posso te ajudar?"
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={create}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Zap className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Nenhuma resposta rápida ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((q) => (
            <Card key={q.id} className="shadow-soft">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm">
                  <Badge variant="secondary" className="font-mono">/{q.shortcut}</Badge>
                </CardTitle>
                <Button variant="ghost" size="icon" onClick={() => remove(q.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{q.content}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
