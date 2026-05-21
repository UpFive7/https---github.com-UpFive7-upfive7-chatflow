import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Inbox, MessageSquare, Users, Clock } from "lucide-react";

export const Route = createFileRoute("/_app/dashboard")({ component: Dashboard });

function Dashboard() {
  const { data } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const iso = today.toISOString();
      const [open, pending, contacts, msgs] = await Promise.all([
        supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "open"),
        supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("contacts").select("id", { count: "exact", head: true }),
        supabase.from("messages").select("id", { count: "exact", head: true }).gte("created_at", iso),
      ]);
      return {
        open: open.count ?? 0,
        pending: pending.count ?? 0,
        contacts: contacts.count ?? 0,
        msgsToday: msgs.count ?? 0,
      };
    },
  });

  const cards = [
    { label: "Atendimentos abertos", value: data?.open ?? "—", icon: Inbox, color: "text-primary" },
    { label: "Aguardando", value: data?.pending ?? "—", icon: Clock, color: "text-orange-500" },
    { label: "Mensagens hoje", value: data?.msgsToday ?? "—", icon: MessageSquare, color: "text-green-500" },
    { label: "Contatos", value: data?.contacts ?? "—", icon: Users, color: "text-purple-500" },
  ];

  return (
    <div className="p-6">
      <h1 className="mb-6 text-2xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
                <Icon className={`h-5 w-5 ${c.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{c.value}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card className="mt-6">
        <CardHeader><CardTitle>Próximos passos</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>1. Crie um canal em <strong>Canais</strong> e copie o ID + Worker Token.</p>
          <p>2. Suba o worker no VPS (veja <code>worker/README.md</code>).</p>
          <p>3. Clique "Conectar" no canal e escaneie o QR.</p>
          <p>4. Mensagens recebidas aparecem em <strong>Atendimentos</strong> em tempo real.</p>
        </CardContent>
      </Card>
    </div>
  );
}
