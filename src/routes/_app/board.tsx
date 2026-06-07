import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/board")({ component: BoardPage });

type Status = "open" | "pending" | "closed";

type Ticket = {
  id: string;
  status: Status;
  last_message_at: string;
  unread_count: number;
  contact: { name: string | null; phone: string | null; wa_id: string } | null;
};

const COLUMNS: { id: Status; title: string; tone: string }[] = [
  { id: "open", title: "Abertos", tone: "bg-primary" },
  { id: "pending", title: "Aguardando", tone: "bg-warning" },
  { id: "closed", title: "Resolvidos", tone: "bg-success" },
];

function BoardPage() {
  const qc = useQueryClient();
  const [dragId, setDragId] = useState<string | null>(null);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["board-tickets"],
    queryFn: async (): Promise<Ticket[]> => {
      const { data, error } = await supabase
        .from("tickets")
        .select("id,status,last_message_at,unread_count,contact:contacts(name,phone,wa_id)")
        .order("last_message_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Ticket[];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("rt-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, () => {
        qc.invalidateQueries({ queryKey: ["board-tickets"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  async function moveTo(status: Status, id: string) {
    const prev = tickets.find((t) => t.id === id)?.status;
    if (!prev || prev === status) return;
    const { error } = await supabase.from("tickets").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Status atualizado");
    qc.invalidateQueries({ queryKey: ["board-tickets"] });
  }

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Kanban</h1>
        <p className="text-sm text-muted-foreground">Arraste os cards para mudar o status do atendimento.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => {
          const items = tickets.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragId && moveTo(col.id, dragId)}
              className="flex flex-col rounded-xl border bg-muted/30 p-3"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className={cn("h-2 w-2 rounded-full", col.tone)} />
                <h2 className="text-sm font-semibold">{col.title}</h2>
                <Badge variant="secondary" className="ml-auto text-[10px]">{items.length}</Badge>
              </div>
              <div className="flex min-h-[60vh] flex-col gap-2">
                {isLoading && <p className="text-xs text-muted-foreground">Carregando...</p>}
                {!isLoading && items.length === 0 && (
                  <p className="rounded-md border border-dashed py-6 text-center text-xs text-muted-foreground">
                    Solte aqui
                  </p>
                )}
                {items.map((t) => (
                  <Link
                    key={t.id}
                    to="/tickets"
                    search={{ id: t.id }}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => setDragId(null)}
                  >
                    <Card className="cursor-grab gap-2 p-3 shadow-soft transition-shadow hover:shadow-elegant active:cursor-grabbing">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-8 w-8">
                          <AvatarFallback className="bg-primary/10 text-xs text-primary">
                            {(t.contact?.name || "?").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">
                            {t.contact?.name || t.contact?.phone || t.contact?.wa_id}
                          </div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {new Date(t.last_message_at).toLocaleString("pt-BR")}
                          </div>
                        </div>
                        {t.unread_count > 0 && (
                          <Badge className="h-5 min-w-5 rounded-full px-1 text-[10px]">{t.unread_count}</Badge>
                        )}
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
