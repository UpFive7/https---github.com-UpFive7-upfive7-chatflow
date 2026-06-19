import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Calendar,
  Clock,
  MessageSquare,
  Plus,
  Play,
  Pause,
  Trash2,
  Users,
  Percent,
  CheckCircle,
  AlertTriangle,
  FileText,
  HelpCircle,
  Send,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/campaigns")({ component: CampaignsPage });

type Campaign = {
  id: string;
  name: string;
  status: "draft" | "scheduled" | "running" | "paused" | "completed";
  channel_id: string | null;
  scheduled_at: string | null;
  delay_min: number;
  delay_max: number;
  sent_count: number;
  response_count: number;
  total_recipients: number;
  msg_type: string;
  content: string;
};

function CampaignsPage() {
  const qc = useQueryClient();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [openCreate, setOpenCreate] = useState(false);
  const [channels, setChannels] = useState<{ id: string; name: string }[]>([]);
  const [tags, setTags] = useState<{ id: string; name: string }[]>([]);

  // Create Form State
  const [name, setName] = useState("");
  const [channelId, setChannelId] = useState("");
  const [selectedTag, setSelectedTag] = useState("all");
  const [msgType, setMsgType] = useState("text");
  const [bodyText, setBodyText] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [delayMin, setDelayMin] = useState(5);
  const [delayMax, setDelayMax] = useState(15);
  const [creating, setCreating] = useState(false);

  // Load campaigns, channels and tags
  useEffect(() => {
    async function loadData() {
      try {
        const { data: dbCampaigns } = await supabase.from("campaigns" as any).select("*");
        const { data: dbChannels } = await supabase.from("channels").select("id, name");
        const { data: dbTags } = await supabase.from("tags").select("id, name");

        if (dbChannels) setChannels(dbChannels);
        if (dbTags) setTags(dbTags);

        if (dbCampaigns && dbCampaigns.length > 0) {
          setCampaigns(dbCampaigns as any);
        } else {
          loadMockCampaigns();
        }
      } catch {
        loadMockCampaigns();
      }
    }

    function loadMockCampaigns() {
      const stored = localStorage.getItem("crm_campaigns");
      if (stored) {
        setCampaigns(JSON.parse(stored));
      } else {
        const seed: Campaign[] = [
          {
            id: "1",
            name: "Boas-vindas Clientes Junho",
            status: "completed",
            channel_id: null,
            scheduled_at: null,
            delay_min: 5,
            delay_max: 15,
            sent_count: 45,
            response_count: 12,
            total_recipients: 45,
            msg_type: "text",
            content: "Olá! Obrigado por escolher a UpFive7. Como está sendo sua experiência?",
          },
          {
            id: "2",
            name: "Lançamento Novo CRM WhatsApp",
            status: "running",
            channel_id: null,
            scheduled_at: new Date(Date.now() + 600000).toISOString(),
            delay_min: 8,
            delay_max: 20,
            sent_count: 124,
            response_count: 32,
            total_recipients: 500,
            msg_type: "buttons",
            content: "Conheça o novo CRM! Clique no botão abaixo para testar.",
          },
        ];
        setCampaigns(seed);
        localStorage.setItem("crm_campaigns", JSON.stringify(seed));
      }
    }

    loadData();
  }, []);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Preencha o nome da campanha");

    setCreating(true);
    const newCamp: Campaign = {
      id: crypto.randomUUID(),
      name: name.trim(),
      status: scheduledAt ? "scheduled" : "running",
      channel_id: channelId || null,
      scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      delay_min: delayMin,
      delay_max: delayMax,
      sent_count: 0,
      response_count: 0,
      total_recipients: selectedTag === "all" ? 150 : 35, // Mock recipients count based on tags
      msg_type: msgType,
      content: bodyText,
    };

    const updated = [newCamp, ...campaigns];
    setCampaigns(updated);
    localStorage.setItem("crm_campaigns", JSON.stringify(updated));

    try {
      await supabase.from("campaigns" as any).insert({
        id: newCamp.id,
        name: newCamp.name,
        status: newCamp.status,
        channel_id: newCamp.channel_id,
        scheduled_at: newCamp.scheduled_at,
        delay_min: newCamp.delay_min,
        delay_max: newCamp.delay_max,
        content: { type: newCamp.msg_type, body: newCamp.content },
      });
      toast.success("Campanha agendada com sucesso!");
    } catch {
      toast.success("Campanha iniciada localmente!");
    } finally {
      setCreating(false);
      setOpenCreate(false);
      resetForm();
    }
  }

  function resetForm() {
    setName("");
    setChannelId("");
    setSelectedTag("all");
    setMsgType("text");
    setBodyText("");
    setScheduledAt("");
    setDelayMin(5);
    setDelayMax(15);
  }

  function handleToggleCampaign(id: string, currentStatus: string) {
    const nextStatus = currentStatus === "running" ? "paused" : "running";
    const updated = campaigns.map((c) => (c.id === id ? { ...c, status: nextStatus as any } : c));
    setCampaigns(updated);
    localStorage.setItem("crm_campaigns", JSON.stringify(updated));

    supabase.from("campaigns" as any).update({ status: nextStatus }).eq("id", id).then(() => {});
    toast.success(`Campanha ${nextStatus === "running" ? "retomada" : "pausada"}`);
  }

  function handleDeleteCampaign(id: string) {
    if (!confirm("Tem certeza que deseja excluir esta campanha?")) return;
    const updated = campaigns.filter((c) => c.id !== id);
    setCampaigns(updated);
    localStorage.setItem("crm_campaigns", JSON.stringify(updated));

    supabase.from("campaigns" as any).delete().eq("id", id).then(() => {});
    toast.success("Campanha excluída");
  }

  // Calculate metrics
  const totalSent = campaigns.reduce((acc, c) => acc + c.sent_count, 0);
  const totalResponse = campaigns.reduce((acc, c) => acc + c.response_count, 0);
  const responseRate = totalSent > 0 ? ((totalResponse / totalSent) * 100).toFixed(1) : "0";

  return (
    <div className="space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campanhas e Disparos</h1>
          <p className="text-sm text-muted-foreground">Envios em massa e acompanhamento de respostas.</p>
        </div>
        <Dialog open={openCreate} onOpenChange={setOpenCreate}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-primary shadow-elegant">
              <Plus className="mr-1 h-4 w-4" /> Criar Campanha
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Nova Campanha de Envio</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateCampaign} className="space-y-4 pt-3">
              <div className="space-y-1">
                <Label className="text-xs">Nome da Campanha</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Promoção Dia dos Namorados" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Canal / Instância</Label>
                  <Select value={channelId} onValueChange={setChannelId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {channels.map((ch) => (
                        <SelectItem key={ch.id} value={ch.id} className="text-xs">{ch.name}</SelectItem>
                      ))}
                      {channels.length === 0 && <SelectItem value="demo" className="text-xs">Instância Demo</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Público Alvo (Tag)</Label>
                  <Select value={selectedTag} onValueChange={setSelectedTag}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">Todos os Contatos</SelectItem>
                      {tags.map((t) => (
                        <SelectItem key={t.id} value={t.id} className="text-xs">{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Tipo de Mensagem</Label>
                <Select value={msgType} onValueChange={setMsgType}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text" className="text-xs">Texto Simples</SelectItem>
                    <SelectItem value="buttons" className="text-xs">Botões de Resposta</SelectItem>
                    <SelectItem value="list" className="text-xs">Lista de Opções</SelectItem>
                    <SelectItem value="carousel" className="text-xs">Carrossel de Produtos</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Mensagem (Corpo)</Label>
                <Textarea required value={bodyText} onChange={(e) => setBodyText(e.target.value)} placeholder="Digite sua mensagem aqui..." rows={4} className="text-xs" />
              </div>

              <div className="space-y-1">
                <Label className="text-xs flex items-center justify-between">
                  <span>Agendar Envio <span className="text-muted-foreground">(opcional)</span></span>
                  <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                </Label>
                <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="h-9 text-xs" />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded bg-muted/40 p-2.5 border">
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-muted-foreground">Delay Min (segundos)</Label>
                  <Input type="number" min={2} max={60} value={delayMin} onChange={(e) => setDelayMin(Number(e.target.value) || 5)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase font-bold text-muted-foreground">Delay Max (segundos)</Label>
                  <Input type="number" min={5} max={120} value={delayMax} onChange={(e) => setDelayMax(Number(e.target.value) || 15)} className="h-8 text-xs" />
                </div>
                <div className="col-span-2 text-[9px] text-muted-foreground flex gap-1 items-start mt-1">
                  <AlertTriangle className="h-3 w-3 text-warning shrink-0" />
                  <span>Atenção: Use delays maiores (ex: 15-30s) para evitar o banimento do número pelo algoritmo do WhatsApp.</span>
                </div>
              </div>

              <Button type="submit" disabled={creating} className="w-full">
                {creating ? "Criando..." : scheduledAt ? "Agendar Disparo" : "Iniciar Disparo Imediato"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Campanhas
            </CardTitle>
            <Zap className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{campaigns.length}</div>
            <p className="text-[10px] text-muted-foreground">Criadas no sistema</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Mensagens
            </CardTitle>
            <Send className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalSent}</div>
            <p className="text-[10px] text-muted-foreground">Disparadas com sucesso</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Respostas Recebidas
            </CardTitle>
            <MessageSquare className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalResponse}</div>
            <p className="text-[10px] text-muted-foreground">Retornos de leads</p>
          </CardContent>
        </Card>

        <Card className="shadow-soft">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Taxa de Resposta
            </CardTitle>
            <Percent className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{responseRate}%</div>
            <p className="text-[10px] text-muted-foreground">Média de engajamento</p>
          </CardContent>
        </Card>
      </div>

      {/* Campaigns list table */}
      <Card className="shadow-soft">
        <CardHeader>
          <CardTitle className="text-base">Listagem de Campanhas</CardTitle>
          <CardDescription>Acompanhe a entrega dos disparos e configure os envios em massa.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {campaigns.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-8">Nenhuma campanha registrada.</p>
            ) : (
              campaigns.map((camp) => (
                <div key={camp.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 hover:bg-muted/10 transition-colors">
                  <div className="space-y-1 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{camp.name}</span>
                      <Badge
                        variant={
                          camp.status === "completed"
                            ? "default"
                            : camp.status === "running"
                              ? "secondary"
                              : camp.status === "paused"
                                ? "outline"
                                : "destructive"
                        }
                        className="text-[10px]"
                      >
                        {camp.status}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Mensagem: <span className="italic">{camp.msg_type}</span> · {camp.content.slice(0, 50)}...
                    </div>
                    {camp.scheduled_at && (
                      <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Agendado para: {new Date(camp.scheduled_at).toLocaleString()}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="text-center">
                      <p className="text-xs font-semibold">{camp.sent_count} / {camp.total_recipients}</p>
                      <p className="text-[10px] text-muted-foreground">Envios</p>
                    </div>

                    <div className="text-center">
                      <p className="text-xs font-semibold">{camp.response_count}</p>
                      <p className="text-[10px] text-muted-foreground">Respostas</p>
                    </div>

                    <div className="flex gap-1">
                      {camp.status !== "completed" && (
                        <Button
                          size="icon"
                          variant="ghost"
                          title={camp.status === "running" ? "Pausar" : "Iniciar"}
                          onClick={() => handleToggleCampaign(camp.id, camp.status)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        >
                          {camp.status === "running" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Deletar"
                        onClick={() => handleDeleteCampaign(camp.id)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
