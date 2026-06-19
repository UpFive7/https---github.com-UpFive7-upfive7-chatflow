import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Play,
  Trash2,
  Zap,
  Tag,
  ArrowRight,
  GitBranch,
  UserCheck,
  Activity,
  Layers,
  Settings,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/automations")({ component: AutomationsPage });

type AutomationRule = {
  id: string;
  name: string;
  trigger_event: "new_lead" | "keyword" | "stage_changed" | "inactive_24h";
  action_type: "apply_tag" | "transfer" | "send_message" | "start_flow";
  trigger_config: Record<string, any>;
  action_config: Record<string, any>;
  active: boolean;
};

const TRIGGERS = [
  { value: "new_lead", label: "Novo Lead Criado", desc: "Disparado quando um novo contato inicia conversa" },
  { value: "keyword", label: "Mensagem com Palavra-chave", desc: "Disparado quando o contato envia texto específico" },
  { value: "stage_changed", label: "Etapa do Funil Alterada", desc: "Disparado quando move o lead de coluna" },
  { value: "inactive_24h", label: "Sem resposta por 24h", desc: "Disparado após 24 horas de inatividade" },
];

const ACTIONS = [
  { value: "apply_tag", label: "Aplicar Etiqueta/Tag", desc: "Adiciona uma etiqueta de identificação ao lead" },
  { value: "transfer", label: "Transferir para Fila", desc: "Direciona o atendimento para um setor específico" },
  { value: "send_message", label: "Enviar Mensagem Automática", desc: "Responde o cliente com texto imediato" },
  { value: "start_flow", label: "Iniciar Fluxo do Chatbot", desc: "Inicia o menu de atendimento interativo" },
];

function AutomationsPage() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [openCreate, setOpenCreate] = useState(false);
  const [tags, setTags] = useState<{ id: string; name: string }[]>([]);
  const [queues, setQueues] = useState<{ id: string; name: string }[]>([]);
  const [flows, setFlows] = useState<{ id: string; name: string }[]>([]);

  // Form states
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<AutomationRule["trigger_event"]>("keyword");
  const [action, setAction] = useState<AutomationRule["action_type"]>("send_message");
  const [keywordVal, setKeywordVal] = useState("");
  const [textVal, setTextVal] = useState("");
  const [tagId, setTagId] = useState("");
  const [queueId, setQueueId] = useState("");
  const [flowId, setFlowId] = useState("");
  const [creating, setCreating] = useState(false);

  // Load configurations
  useEffect(() => {
    async function loadConfig() {
      try {
        const { data: dbRules } = await supabase.from("automation_rules" as any).select("*");
        const { data: dbTags } = await supabase.from("tags").select("id, name");
        const { data: dbQueues } = await supabase.from("queues").select("id, name");
        const { data: dbFlows } = await supabase.from("flows" as any).select("id, name");

        if (dbTags) setTags(dbTags);
        if (dbQueues) setQueues(dbQueues);
        if (dbFlows) setFlows(dbFlows as any);

        if (dbRules && dbRules.length > 0) {
          setRules(dbRules as any);
        } else {
          loadMockRules();
        }
      } catch {
        loadMockRules();
      }
    }

    function loadMockRules() {
      const stored = localStorage.getItem("crm_automations");
      if (stored) {
        setRules(JSON.parse(stored));
      } else {
        const seed: AutomationRule[] = [
          {
            id: "1",
            name: "Boas-vindas novos leads",
            trigger_event: "new_lead",
            action_type: "start_flow",
            trigger_config: {},
            action_config: { flowId: "1" },
            active: true,
          },
          {
            id: "2",
            name: "Gatilho Preço/Planos",
            trigger_event: "keyword",
            action_type: "send_message",
            trigger_config: { keyword: "preco, valor, planos, contratar" },
            action_config: { text: "Olá! Conheça nossos planos acessando: https://upfive7.com.br/planos" },
            active: true,
          },
        ];
        setRules(seed);
        localStorage.setItem("crm_automations", JSON.stringify(seed));
      }
    }

    loadConfig();
  }, []);

  async function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Preencha o nome da regra");

    setCreating(true);
    const trigger_config: Record<string, any> = {};
    if (trigger === "keyword") trigger_config.keyword = keywordVal;

    const action_config: Record<string, any> = {};
    if (action === "send_message") action_config.text = textVal;
    if (action === "apply_tag") action_config.tagId = tagId;
    if (action === "transfer") action_config.queueId = queueId;
    if (action === "start_flow") action_config.flowId = flowId;

    const newRule: AutomationRule = {
      id: crypto.randomUUID(),
      name: name.trim(),
      trigger_event: trigger,
      action_type: action,
      trigger_config,
      action_config,
      active: true,
    };

    const updated = [...rules, newRule];
    setRules(updated);
    localStorage.setItem("crm_automations", JSON.stringify(updated));

    try {
      await supabase.from("automation_rules" as any).insert({
        id: newRule.id,
        name: newRule.name,
        trigger_event: newRule.trigger_event,
        conditions: newRule.trigger_config,
        action_type: newRule.action_type,
        action_config: newRule.action_config,
        active: newRule.active,
        company_id: "00000000-0000-0000-0000-000000000000",
      });
      toast.success("Regra de automação criada!");
    } catch {
      toast.success("Regra criada localmente!");
    } finally {
      setCreating(false);
      setOpenCreate(false);
      resetForm();
    }
  }

  function resetForm() {
    setName("");
    setTrigger("keyword");
    setAction("send_message");
    setKeywordVal("");
    setTextVal("");
    setTagId("");
    setQueueId("");
    setFlowId("");
  }

  function handleToggleRule(id: string, active: boolean) {
    const updated = rules.map((r) => (r.id === id ? { ...r, active } : r));
    setRules(updated);
    localStorage.setItem("crm_automations", JSON.stringify(updated));

    supabase
      .from("automation_rules" as any)
      .update({ active })
      .eq("id", id)
      .then(() => {});

    toast.success(`Regra ${active ? "ativada" : "desativada"}`);
  }

  function handleDeleteRule(id: string) {
    if (!confirm("Excluir esta regra de automação?")) return;
    const updated = rules.filter((r) => r.id !== id);
    setRules(updated);
    localStorage.setItem("crm_automations", JSON.stringify(updated));

    supabase.from("automation_rules" as any).delete().eq("id", id).then(() => {});
    toast.success("Regra excluída");
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Automações</h1>
          <p className="text-sm text-muted-foreground">Configure gatilhos e respostas inteligentes.</p>
        </div>
        <Dialog open={openCreate} onOpenChange={setOpenCreate}>
          <DialogTrigger asChild>
            <Button className="bg-gradient-primary shadow-elegant">
              <Plus className="mr-1 h-4 w-4" /> Nova Regra
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Nova Regra de Automação</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreateRule} className="space-y-4 pt-3">
              <div className="space-y-1">
                <Label className="text-xs">Nome da Regra</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Direcionar para Suporte" />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Se isso acontecer (Gatilho)</Label>
                <Select value={trigger} onValueChange={(val: any) => setTrigger(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TRIGGERS.map((t) => (
                      <SelectItem key={t.value} value={t.value} className="text-xs">{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {trigger === "keyword" && (
                <div className="space-y-1">
                  <Label className="text-xs">Palavra-chave Gatilho</Label>
                  <Input required value={keywordVal} onChange={(e) => setKeywordVal(e.target.value)} placeholder="preco, planos, suporte (separadas por vírgula)" className="h-9 text-xs" />
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">Então execute isso (Ação)</Label>
                <Select value={action} onValueChange={(val: any) => setAction(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIONS.map((a) => (
                      <SelectItem key={a.value} value={a.value} className="text-xs">{a.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {action === "send_message" && (
                <div className="space-y-1">
                  <Label className="text-xs">Mensagem Automática</Label>
                  <Textarea required value={textVal} onChange={(e) => setTextVal(e.target.value)} placeholder="Mensagem que será enviada de volta..." rows={3} className="text-xs" />
                </div>
              )}

              {action === "apply_tag" && (
                <div className="space-y-1">
                  <Label className="text-xs">Etiqueta / Tag</Label>
                  <Select value={tagId} onValueChange={setTagId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione a Tag..." />
                    </SelectTrigger>
                    <SelectContent>
                      {tags.map((t) => (
                        <SelectItem key={t.id} value={t.id} className="text-xs">{t.name}</SelectItem>
                      ))}
                      {tags.length === 0 && <SelectItem value="demo" className="text-xs">Tag Suporte</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {action === "transfer" && (
                <div className="space-y-1">
                  <Label className="text-xs">Fila / Setor</Label>
                  <Select value={queueId} onValueChange={setQueueId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione a Fila..." />
                    </SelectTrigger>
                    <SelectContent>
                      {queues.map((q) => (
                        <SelectItem key={q.id} value={q.id} className="text-xs">{q.name}</SelectItem>
                      ))}
                      {queues.length === 0 && <SelectItem value="demo" className="text-xs">Suporte Técnico</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {action === "start_flow" && (
                <div className="space-y-1">
                  <Label className="text-xs">Fluxo do Chatbot</Label>
                  <Select value={flowId} onValueChange={setFlowId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Selecione o Fluxo..." />
                    </SelectTrigger>
                    <SelectContent>
                      {flows.map((f) => (
                        <SelectItem key={f.id} value={f.id} className="text-xs">{f.name}</SelectItem>
                      ))}
                      {flows.length === 0 && <SelectItem value="demo" className="text-xs">Menu Principal</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <Button type="submit" disabled={creating} className="w-full">
                {creating ? "Criando..." : "Criar Regra"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Rules list */}
      <div className="grid gap-4 md:grid-cols-2">
        {rules.length === 0 ? (
          <p className="col-span-2 text-center text-xs text-muted-foreground py-8">Nenhuma regra de automação cadastrada.</p>
        ) : (
          rules.map((rule) => {
            const trig = TRIGGERS.find((t) => t.value === rule.trigger_event);
            const act = ACTIONS.find((a) => a.value === rule.action_type);

            return (
              <Card key={rule.id} className="shadow-soft hover:shadow-elegant transition-shadow relative">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-4">
                    <CardTitle className="text-sm font-semibold">{rule.name}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={rule.active}
                        onCheckedChange={(val) => handleToggleRule(rule.id, val)}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteRule(rule.id)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <CardDescription className="text-xs">Automação baseada em eventos</CardDescription>
                </CardHeader>
                <CardContent className="text-xs space-y-2.5">
                  <div className="flex items-center gap-2 rounded bg-muted/40 p-2 border">
                    <div className="flex flex-col flex-1">
                      <span className="font-semibold text-foreground/80 flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-primary" /> Se: {trig?.label}
                      </span>
                      {rule.trigger_event === "keyword" && (
                        <span className="text-[10px] text-muted-foreground ml-5">
                          Termo: "{rule.trigger_config.keyword}"
                        </span>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    <div className="flex flex-col flex-1">
                      <span className="font-semibold text-foreground/80 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-blue-500" /> Fazer: {act?.label}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
