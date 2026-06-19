import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import {
  TrendingUp,
  Clock,
  Users,
  MessageSquare,
  DollarSign,
  Award,
  Calendar,
} from "lucide-react";

export const Route = createFileRoute("/_app/reports")({ component: ReportsPage });

// Chart configs for tailwind colors
const messageConfig = {
  inbound: { label: "Recebidas", color: "var(--color-chart-1)" },
  outbound: { label: "Enviadas", color: "var(--color-chart-2)" },
} satisfies ChartConfig;

const stageConfig = {
  leads: { label: "Leads", color: "var(--color-chart-3)" },
} satisfies ChartConfig;

function ReportsPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    // Generate beautiful mock reporting statistics matching CRM logic
    const mockData = {
      tmr: "12 min", // Tempo Médio de Resposta
      tmf: "45 min", // Tempo Médio de Finalização
      leadsGenerated: 184,
      totalOpps: 42000, // estimated values
      wonOpps: 28000,
      lostOpps: 5500,

      // Volume of messages (7 days)
      messagesOverTime: [
        { day: "Seg", inbound: 140, outbound: 180 },
        { day: "Ter", inbound: 210, outbound: 260 },
        { day: "Qua", inbound: 180, outbound: 230 },
        { day: "Qui", inbound: 290, outbound: 340 },
        { day: "Sex", inbound: 230, outbound: 290 },
        { day: "Sáb", inbound: 95, outbound: 110 },
        { day: "Dom", inbound: 60, outbound: 80 },
      ],

      // Handled tickets per agent
      agentsActivity: [
        { name: "Guilherme (Você)", tickets: 84 },
        { name: "Ana Paula", tickets: 62 },
        { name: "Rodrigo M.", tickets: 45 },
        { name: "Camila S.", tickets: 31 },
      ],

      // Conversion by stages
      funnelConversion: [
        { stage: "Novo Lead", leads: 184 },
        { stage: "1º Contato", leads: 142 },
        { stage: "Qualificados", leads: 95 },
        { stage: "Proposta", leads: 68 },
        { stage: "Negociação", leads: 40 },
        { stage: "Ganhos", leads: 28 },
      ],

      // Inactivity / Response times during the week (TMR in minutes)
      tmrWeek: [
        { day: "Seg", tmr: 15 },
        { day: "Ter", tmr: 12 },
        { day: "Qua", tmr: 14 },
        { day: "Qui", tmr: 10 },
        { day: "Sex", tmr: 11 },
        { day: "Sáb", tmr: 19 },
        { day: "Dom", tmr: 25 },
      ]
    };

    setStats(mockData);
  }, []);

  if (!stats) {
    return <div className="p-6 text-sm text-muted-foreground">Carregando relatórios...</div>;
  }

  return (
    <div className="space-y-6 p-6">
      {/* Title */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Relatórios Avançados</h1>
          <p className="text-sm text-muted-foreground">Auditoria de performance, equipe e métricas de vendas.</p>
        </div>
        <Badge variant="secondary" className="h-7 text-xs flex gap-1">
          <Calendar className="h-3.5 w-3.5" /> Últimos 7 dias
        </Badge>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tempo Médio Resposta
            </CardTitle>
            <Clock className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.tmr}</div>
            <p className="text-[10px] text-muted-foreground">Desde o primeiro contato</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Novos Leads
            </CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+{stats.leadsGenerated}</div>
            <p className="text-[10px] text-muted-foreground">Capturados no período</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Valor em Negociação
            </CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ {stats.totalOpps.toLocaleString()}</div>
            <p className="text-[10px] text-muted-foreground">Oportunidades em aberto</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Oportunidades Ganhas
            </CardTitle>
            <Award className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">R$ {stats.wonOpps.toLocaleString()}</div>
            <p className="text-[10px] text-muted-foreground">Conversões concluídas</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="tickets" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 md:w-96">
          <TabsTrigger value="tickets">Atendimento</TabsTrigger>
          <TabsTrigger value="sales">Vendas & Funil</TabsTrigger>
          <TabsTrigger value="tmr">Desempenho</TabsTrigger>
        </TabsList>

        {/* Tickets and Messaging volume Tab */}
        <TabsContent value="tickets" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 shadow-soft">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Tráfego de Mensagens</CardTitle>
                <CardDescription>Volume de envios e recebimentos nos canais.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.messagesOverTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="inboundGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="outboundGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Legend verticalAlign="top" height={36} />
                      <Area name="Recebidas" type="monotone" dataKey="inbound" stroke="#f97316" fillOpacity={1} fill="url(#inboundGrad)" />
                      <Area name="Enviadas" type="monotone" dataKey="outbound" stroke="#3b82f6" fillOpacity={1} fill="url(#outboundGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-soft">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Atendimentos por Operador</CardTitle>
                <CardDescription>Número de conversas respondidas por atendente.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.agentsActivity} layout="vertical" margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" fontSize={10} width={100} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar name="Conversas" dataKey="tickets" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Sales funnel and opportunity conversion Tab */}
        <TabsContent value="sales" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="shadow-soft">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Funil de Vendas (Conversão)</CardTitle>
                <CardDescription>Fluxo de leads por etapa do pipeline.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.funnelConversion} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="stage" fontSize={10} tickLine={false} axisLine={false} />
                      <YAxis fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip />
                      <Bar name="Leads" dataKey="leads" fill="#f97316" radius={[4, 4, 0, 0]} barSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-soft">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Análise de Receita</CardTitle>
                <CardDescription>Comparativo financeiro das oportunidades do CRM.</CardDescription>
              </CardHeader>
              <CardContent className="h-72 flex flex-col justify-center gap-6">
                <div className="flex items-center justify-between border-b pb-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Oportunidades Criadas</p>
                    <p className="text-lg font-bold text-foreground">R$ {(stats.totalOpps + stats.wonOpps + stats.lostOpps).toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Volume de Contas</p>
                    <p className="text-lg font-semibold text-muted-foreground">{stats.leadsGenerated} leads</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-emerald-500 font-semibold flex items-center gap-1">🟢 Ganhas (Conversão)</span>
                    <span className="font-bold">R$ {stats.wonOpps.toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                    <div className="bg-emerald-500 h-full rounded-full" style={{ width: "66%" }} />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-destructive font-semibold flex items-center gap-1">🔴 Perdidas</span>
                    <span className="font-bold">R$ {stats.lostOpps.toLocaleString()}</span>
                  </div>
                  <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                    <div className="bg-destructive h-full rounded-full" style={{ width: "13%" }} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TMR and Response time performance Tab */}
        <TabsContent value="tmr" className="space-y-4">
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Evolução do Tempo de Resposta (TMR)</CardTitle>
              <CardDescription>Média semanal de tempo até o operador responder a mensagens inbound (em minutos).</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.tmrWeek} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="day" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Line name="Minutos" type="monotone" dataKey="tmr" stroke="#f97316" strokeWidth={3} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
