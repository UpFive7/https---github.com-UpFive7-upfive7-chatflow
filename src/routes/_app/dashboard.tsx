import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Inbox, MessageSquare, Users, Clock, TrendingUp, CheckCircle2, ArrowUpRight, Smartphone, Zap, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

export const Route = createFileRoute("/_app/dashboard")({ component: Dashboard });

const chartConfig = {
  inbound: { label: "Recebidas", color: "var(--color-chart-1)" },
  outbound: { label: "Enviadas", color: "var(--color-chart-2)" },
} satisfies ChartConfig;

function Dashboard() {
  const { data } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const iso = today.toISOString();
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      weekAgo.setHours(0, 0, 0, 0);

      const [open, pending, closed, contacts, msgs, weekMsgs, channelsCount] = await Promise.all([
        supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "open"),
        supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "closed").gte("updated_at", iso),
        supabase.from("contacts").select("id", { count: "exact", head: true }),
        supabase.from("messages").select("id", { count: "exact", head: true }).gte("created_at", iso),
        supabase.from("messages").select("created_at,direction").gte("created_at", weekAgo.toISOString()).limit(5000),
        supabase.from("channels").select("id", { count: "exact", head: true }).eq("status", "connected"),
      ]);

      // Bucket per day
      const days: Record<string, { day: string; inbound: number; outbound: number }> = {};
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const key = d.toISOString().slice(0, 10);
        days[key] = {
          day: d.toLocaleDateString("pt-BR", { weekday: "short" }),
          inbound: 0,
          outbound: 0,
        };
      }
      (weekMsgs.data ?? []).forEach((m: { created_at: string; direction: string }) => {
        const k = m.created_at.slice(0, 10);
        if (!days[k]) return;
        if (m.direction === "inbound") days[k].inbound++;
        else days[k].outbound++;
      });

      return {
        open: open.count ?? 0,
        pending: pending.count ?? 0,
        closedToday: closed.count ?? 0,
        contacts: contacts.count ?? 0,
        msgsToday: msgs.count ?? 0,
        channels: channelsCount.count ?? 0,
        chart: Object.values(days),
      };
    },
  });

  const cards = [
    {
      label: "Abertos",
      value: data?.open ?? "—",
      icon: Inbox,
      tone: "bg-primary/10 text-primary",
      hint: "Conversas em andamento",
    },
    {
      label: "Aguardando",
      value: data?.pending ?? "—",
      icon: Clock,
      tone: "bg-warning/15 text-warning-foreground",
      hint: "Esperando resposta",
    },
    {
      label: "Conectados",
      value: data?.channels ?? "0",
      icon: Smartphone,
      tone: "bg-emerald-500/10 text-emerald-600",
      hint: "Instâncias WhatsApp",
    },
    {
      label: "Mensagens hoje",
      value: data?.msgsToday ?? "—",
      icon: MessageSquare,
      tone: "bg-info/15 text-info-foreground",
      hint: "Recebidas e enviadas",
    },
    {
      label: "Contatos",
      value: data?.contacts ?? "—",
      icon: Users,
      tone: "bg-accent text-accent-foreground",
      hint: "Base total",
    },
  ];

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Visão geral do atendimento hoje.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/board"><Kanban /> Kanban</Link>
          </Button>
          <Button asChild size="sm" className="bg-gradient-primary shadow-elegant">
            <Link to="/tickets">Abrir atendimentos <ArrowUpRight className="h-4 w-4" /></Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="shadow-soft transition-shadow hover:shadow-elegant">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {c.label}
                </CardTitle>
                <div className={"flex h-8 w-8 items-center justify-center rounded-md " + c.tone}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-semibold tracking-tight">{c.value}</div>
                <p className="mt-1 text-[11px] text-muted-foreground">{c.hint}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 shadow-soft">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Volume de mensagens</CardTitle>
                <CardDescription>Últimos 7 dias</CardDescription>
              </div>
              <Badge variant="secondary" className="gap-1">
                <TrendingUp className="h-3 w-3" /> Tempo real
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="aspect-[16/6] w-full">
              <AreaChart data={data?.chart ?? []} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="inb" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-inbound)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--color-inbound)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="out" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-outbound)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="var(--color-outbound)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
                <YAxis hide />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area dataKey="inbound" stroke="var(--color-inbound)" strokeWidth={2} fill="url(#inb)" />
                <Area dataKey="outbound" stroke="var(--color-outbound)" strokeWidth={2} fill="url(#out)" />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="text-base">Próximos passos</CardTitle>
            <CardDescription>Configure seu CRM em minutos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Step n={1} title="Conecte um canal" desc="Crie a instância e escaneie o QR." to="/channels" />
            <Step n={2} title="Crie filas e tags" desc="Organize por equipe e contexto." to="/queues" />
            <Step n={3} title="Respostas rápidas" desc="Atalhos para mensagens recorrentes." to="/quick-replies" />
            <Step n={4} title="Convide sua equipe" desc="Atribua papéis e atendentes." to="/team" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Step({ n, title, desc, to }: { n: number; title: string; desc: string; to: string }) {
  return (
    <Link to={to} className="group flex items-start gap-3 rounded-md p-2 transition-colors hover:bg-accent">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {n}
      </div>
      <div className="flex-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{desc}</div>
      </div>
      <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}

function Kanban(props: React.SVGProps<SVGSVGElement>) {
  // local re-import to avoid an extra named import
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" {...props}>
      <path d="M6 5v11" /><path d="M12 5v6" /><path d="M18 5v14" /><rect x="3" y="3" width="18" height="18" rx="2" />
    </svg>
  );
}
