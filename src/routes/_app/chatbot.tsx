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
import {
  ArrowRight,
  Bot,
  MessageSquare,
  Plus,
  Play,
  Settings,
  Trash2,
  GitBranch,
  Tag,
  ArrowRightLeft,
  UserCheck,
  Power,
  Layers,
  Save,
  HelpCircle,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/chatbot")({ component: ChatbotPage });

type NodeType =
  | "trigger"
  | "keyword"
  | "text"
  | "media"
  | "list"
  | "button"
  | "carousel"
  | "transfer"
  | "tag"
  | "funnel"
  | "end";

type FlowNode = {
  id: string;
  type: NodeType;
  title: string;
  x: number;
  y: number;
  config: Record<string, any>;
};

type FlowEdge = {
  id: string;
  source: string;
  target: string;
};

type Flow = {
  id: string;
  name: string;
  status: "draft" | "active" | "inactive";
  trigger_keyword: string | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
};

const PIPELINE_STAGES = [
  { id: "new", name: "🆕 Novo Lead" },
  { id: "contact", name: "📞 Em Contato" },
  { id: "proposal", name: "📋 Proposta Enviada" },
  { id: "negotiation", name: "🤝 Em Negociação" },
  { id: "won", name: "✅ Ganho" },
  { id: "lost", name: "❌ Perdido" },
];

const NODE_TYPES: { type: NodeType; label: string; icon: any; color: string; desc: string }[] = [
  { type: "trigger", label: "Início", icon: Play, color: "bg-emerald-500", desc: "Primeiro contato do lead" },
  { type: "keyword", label: "Palavra-chave", icon: Bot, color: "bg-indigo-500", desc: "Gatilho de mensagem recebida" },
  { type: "text", label: "Enviar Texto", icon: MessageSquare, color: "bg-blue-500", desc: "Mensagem de texto simples" },
  { type: "list", label: "Enviar Lista", icon: Layers, color: "bg-orange-500", desc: "Menu interativo de opções" },
  { type: "button", label: "Enviar Botão", icon: GitBranch, color: "bg-pink-500", desc: "Botões interativos rápidos" },
  { type: "transfer", label: "Transferir", icon: UserCheck, color: "bg-purple-500", desc: "Atendimento humano" },
  { type: "tag", label: "Etiqueta", icon: Tag, color: "bg-amber-500", desc: "Adiciona tag ao contato" },
  { type: "funnel", label: "Mover Funil", icon: ArrowRightLeft, color: "bg-cyan-500", desc: "Altera a etapa do lead" },
  { type: "end", label: "Encerrar", icon: Power, color: "bg-rose-500", desc: "Finaliza o atendimento" },
];

function ChatbotPage() {
  const qc = useQueryClient();
  const [flows, setFlows] = useState<Flow[]>([]);
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectingSource, setConnectingSource] = useState<string | null>(null);

  // Load flows from database or localstorage fallback
  useEffect(() => {
    async function fetchFlows() {
      try {
        const { data, error } = await supabase.from("flows" as any).select("*");
        if (error) throw error;
        if (data && data.length > 0) {
          const parsed = data.map((f: any) => ({
            ...f,
            nodes: typeof f.nodes === "string" ? JSON.parse(f.nodes) : f.nodes,
            edges: typeof f.edges === "string" ? JSON.parse(f.edges) : f.edges,
          }));
          setFlows(parsed);
          setSelectedFlow(parsed[0]);
        } else {
          loadLocalStorageFlows();
        }
      } catch {
        loadLocalStorageFlows();
      }
    }

    function loadLocalStorageFlows() {
      const stored = localStorage.getItem("chatbot_flows");
      if (stored) {
        const parsed = JSON.parse(stored);
        setFlows(parsed);
        setSelectedFlow(parsed[0] ?? null);
      } else {
        // Seed default flow
        const defaultFlow: Flow = {
          id: crypto.randomUUID(),
          name: "Fluxo de Triagem Inicial",
          status: "active",
          trigger_keyword: "ola, bom dia, boa tarde, menu",
          nodes: [
            { id: "1", type: "trigger", title: "Início", x: 80, y: 150, config: {} },
            {
              id: "2",
              type: "text",
              title: "Boas-vindas",
              x: 280,
              y: 150,
              config: { text: "Olá! Seja bem-vindo ao suporte da UpFive7. Como posso te ajudar?" },
            },
            {
              id: "3",
              type: "list",
              title: "Opções de Menu",
              x: 480,
              y: 150,
              config: {
                title: "Menu Principal",
                description: "Selecione uma opção:",
                buttonText: "Ver Opções",
                options: [
                  { id: "opt_sales", title: "Comercial", desc: "Ver soluções e orçamentos" },
                  { id: "opt_support", title: "Suporte Técnico", desc: "Ajuda com sistemas" },
                ],
              },
            },
          ],
          edges: [
            { id: "e1", source: "1", target: "2" },
            { id: "e2", source: "2", target: "3" },
          ],
        };
        setFlows([defaultFlow]);
        setSelectedFlow(defaultFlow);
        localStorage.setItem("chatbot_flows", JSON.stringify([defaultFlow]));
      }
    }

    fetchFlows();
  }, []);

  async function handleSaveFlow() {
    if (!selectedFlow) return;
    try {
      const updatedFlows = flows.map((f) => (f.id === selectedFlow.id ? selectedFlow : f));
      setFlows(updatedFlows);
      localStorage.setItem("chatbot_flows", JSON.stringify(updatedFlows));

      const payload = {
        name: selectedFlow.name,
        status: selectedFlow.status,
        trigger_keyword: selectedFlow.trigger_keyword,
        nodes: selectedFlow.nodes,
        edges: selectedFlow.edges,
        company_id: "00000000-0000-0000-0000-000000000000",
      };

      await supabase.from("flows" as any).upsert({ id: selectedFlow.id, ...payload });
      toast.success("Fluxo salvo com sucesso!");
    } catch {
      toast.success("Salvo localmente com sucesso!");
    }
  }

  function handleCreateFlow() {
    const newFlow: Flow = {
      id: crypto.randomUUID(),
      name: `Novo Fluxo ${flows.length + 1}`,
      status: "draft",
      trigger_keyword: "",
      nodes: [{ id: "1", type: "trigger", title: "Início", x: 100, y: 150, config: {} }],
      edges: [],
    };
    const updated = [...flows, newFlow];
    setFlows(updated);
    setSelectedFlow(newFlow);
    localStorage.setItem("chatbot_flows", JSON.stringify(updated));
    toast.success("Novo fluxo criado!");
  }

  function handleDeleteFlow() {
    if (!selectedFlow) return;
    if (!confirm("Excluir este fluxo de chatbot permanentemente?")) return;
    const updated = flows.filter((f) => f.id !== selectedFlow.id);
    setFlows(updated);
    setSelectedFlow(updated[0] ?? null);
    localStorage.setItem("chatbot_flows", JSON.stringify(updated));
    supabase.from("flows" as any).delete().eq("id", selectedFlow.id).then(() => {});
    toast.success("Fluxo removido");
  }

  function handleAddNode(type: NodeType) {
    if (!selectedFlow) return;
    const baseNode = NODE_TYPES.find((n) => n.type === type);
    const newNode: FlowNode = {
      id: crypto.randomUUID().slice(0, 8),
      type,
      title: baseNode?.label ?? "Novo Bloco",
      x: 150 + Math.random() * 80,
      y: 100 + Math.random() * 80,
      config:
        type === "text"
          ? { text: "" }
          : type === "list"
            ? { title: "", description: "", buttonText: "Opções", options: [] }
            : type === "button"
              ? { description: "", buttons: [] }
              : {},
    };

    setSelectedFlow({
      ...selectedFlow,
      nodes: [...selectedFlow.nodes, newNode],
    });
    setSelectedNodeId(newNode.id);
  }

  function handleDeleteNode(nodeId: string) {
    if (!selectedFlow) return;
    setSelectedFlow({
      ...selectedFlow,
      nodes: selectedFlow.nodes.filter((n) => n.id !== nodeId),
      edges: selectedFlow.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    });
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  }

  function handleStartConnection(nodeId: string) {
    setConnectingSource(nodeId);
    toast.message("Conectando nó", { description: "Selecione o nó de destino para criar a ligação." });
  }

  function handleEndConnection(targetId: string) {
    if (!selectedFlow || !connectingSource || connectingSource === targetId) {
      setConnectingSource(null);
      return;
    }

    const alreadyConnected = selectedFlow.edges.some(
      (e) => e.source === connectingSource && e.target === targetId,
    );

    if (alreadyConnected) {
      setConnectingSource(null);
      return;
    }

    const newEdge: FlowEdge = {
      id: `e-${connectingSource}-${targetId}`,
      source: connectingSource,
      target: targetId,
    };

    setSelectedFlow({
      ...selectedFlow,
      edges: [...selectedFlow.edges, newEdge],
    });
    setConnectingSource(null);
    toast.success("Conexão criada!");
  }

  function updateNodeConfig(nodeId: string, patch: Record<string, any>) {
    if (!selectedFlow) return;
    setSelectedFlow({
      ...selectedFlow,
      nodes: selectedFlow.nodes.map((n) =>
        n.id === nodeId ? { ...n, config: { ...n.config, ...patch } } : n,
      ),
    });
  }

  function updateNodeTitle(nodeId: string, title: string) {
    if (!selectedFlow) return;
    setSelectedFlow({
      ...selectedFlow,
      nodes: selectedFlow.nodes.map((n) => (n.id === nodeId ? { ...n, title } : n)),
    });
  }

  const selectedNode = selectedFlow?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="flex h-screen flex-col bg-muted/20">
      {/* Header Bar */}
      <div className="flex h-14 items-center justify-between border-b bg-card px-6">
        <div className="flex items-center gap-4">
          <Bot className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-semibold tracking-tight">Chatbot Visual</h1>
          {flows.length > 0 && (
            <Select
              value={selectedFlow?.id}
              onValueChange={(val) => {
                const found = flows.find((f) => f.id === val);
                if (found) {
                  setSelectedFlow(found);
                  setSelectedNodeId(null);
                }
              }}
            >
              <SelectTrigger className="h-8 w-64 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {flows.map((f) => (
                  <SelectItem key={f.id} value={f.id} className="text-xs">
                    {f.name} {f.status === "active" ? "🟢" : "⚪"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleCreateFlow}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Novo Fluxo
          </Button>
        </div>

        {selectedFlow && (
          <div className="flex items-center gap-2">
            <Select
              value={selectedFlow.status}
              onValueChange={(val: any) => setSelectedFlow({ ...selectedFlow, status: val })}
            >
              <SelectTrigger className="h-8 w-28 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active" className="text-xs">Ativo</SelectItem>
                <SelectItem value="inactive" className="text-xs">Inativo</SelectItem>
                <SelectItem value="draft" className="text-xs">Rascunho</SelectItem>
              </SelectContent>
            </Select>

            <Button size="sm" onClick={handleSaveFlow} className="h-8 text-xs gap-1">
              <Save className="h-3.5 w-3.5" /> Salvar
            </Button>
            <Button size="sm" variant="destructive" onClick={handleDeleteFlow} className="h-8 text-xs">
              Excluir
            </Button>
          </div>
        )}
      </div>

      {selectedFlow ? (
        <div className="flex flex-1 overflow-hidden">
          {/* Left Toolbox */}
          <div className="w-64 border-r bg-card p-4 space-y-3 shrink-0">
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                Blocos de Ação
              </h3>
              <p className="text-[11px] text-muted-foreground mb-4">
                Clique nos blocos abaixo para adicioná-los ao canvas.
              </p>
            </div>
            <ScrollArea className="h-[75vh]">
              <div className="space-y-2 pr-2">
                {NODE_TYPES.map((nt) => {
                  const Icon = nt.icon;
                  return (
                    <button
                      key={nt.type}
                      onClick={() => handleAddNode(nt.type)}
                      className="flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left text-xs transition-all hover:bg-accent hover:border-primary/30"
                    >
                      <div className={`p-1.5 rounded text-white ${nt.color}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold">{nt.label}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{nt.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>

          {/* Visual Canvas Area */}
          <div className="flex-1 relative overflow-auto bg-slate-900/5 dark:bg-slate-950/20 p-8 select-none">
            {/* Connection instruction alert */}
            {connectingSource && (
              <div className="absolute top-4 left-4 z-10 flex items-center gap-2 rounded-full bg-primary/95 text-primary-foreground px-4 py-2 text-xs shadow">
                <GitBranch className="h-4 w-4 animate-pulse" />
                <span>Modo de conexão: Selecione o bloco de destino</span>
                <Button
                  size="xs"
                  variant="secondary"
                  className="ml-2 h-5 py-0 px-2 text-[10px]"
                  onClick={() => setConnectingSource(null)}
                >
                  Cancelar
                </Button>
              </div>
            )}

            <div className="absolute inset-0 z-0 opacity-10" style={{
              backgroundImage: "radial-gradient(circle, #e2e8f0 1.5px, transparent 1.5px)",
              backgroundSize: "24px 24px"
            }} />

            {/* Nodes Render */}
            <div className="relative w-[2000px] h-[2000px] z-10">
              {selectedFlow.nodes.map((n) => {
                const isSelected = selectedNodeId === n.id;
                const config = NODE_TYPES.find((nt) => nt.type === n.type);
                const Icon = config?.icon ?? HelpCircle;

                return (
                  <div
                    key={n.id}
                    style={{ left: n.x, top: n.y }}
                    onClick={() => {
                      if (connectingSource) {
                        handleEndConnection(n.id);
                      } else {
                        setSelectedNodeId(n.id);
                      }
                    }}
                    className={`absolute w-52 rounded-xl border bg-card text-card-foreground shadow-lg transition-all ${
                      isSelected
                        ? "ring-2 ring-primary border-primary shadow-elegantScale"
                        : "border-border"
                    } cursor-pointer`}
                  >
                    <div className="flex items-center justify-between border-b p-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`p-1.5 rounded text-white ${config?.color ?? "bg-slate-500"}`}>
                          <Icon className="h-3 w-3" />
                        </div>
                        <span className="text-[11px] font-bold uppercase text-muted-foreground truncate">
                          {config?.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Conectar"
                          className="h-5 w-5 text-muted-foreground hover:text-primary"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartConnection(n.id);
                          }}
                        >
                          <GitBranch className="h-3 w-3" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5 text-muted-foreground hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteNode(n.id);
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="p-3 text-xs">
                      <p className="font-semibold text-foreground truncate">{n.title}</p>
                      {n.type === "text" && n.config.text && (
                        <p className="mt-1 text-[10px] text-muted-foreground line-clamp-2">
                          💬 {n.config.text}
                        </p>
                      )}
                      {n.type === "keyword" && selectedFlow.trigger_keyword && (
                        <p className="mt-1 text-[10px] text-muted-foreground truncate">
                          🔑 {selectedFlow.trigger_keyword}
                        </p>
                      )}
                      {n.type === "list" && n.config.options?.length > 0 && (
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          📋 Menu com {n.config.options.length} opções
                        </p>
                      )}
                      {/* Out connections indicators */}
                      {selectedFlow.edges.filter((e) => e.source === n.id).length > 0 && (
                        <div className="mt-2 flex items-center justify-end text-[9px] text-muted-foreground gap-0.5">
                          <span>Conectado</span>
                          <ArrowRight className="h-2.5 w-2.5 text-emerald-500" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Properties Panel */}
          <div className="w-80 border-l bg-card p-4 shrink-0">
            {selectedNode ? (
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-semibold tracking-tight">Propriedades do Bloco</h3>
                  <p className="text-xs text-muted-foreground">Configure as propriedades do nó selecionado.</p>
                </div>
                <Separator />

                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Título de Exibição</Label>
                    <Input
                      value={selectedNode.title}
                      onChange={(e) => updateNodeTitle(selectedNode.id, e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>

                  {selectedNode.type === "trigger" && (
                    <div className="space-y-2 rounded bg-muted/40 p-3 text-xs">
                      <p className="font-semibold">Nó de Entrada</p>
                      <p className="text-muted-foreground text-[11px]">
                        Esse nó representa a ativação do fluxo quando o lead envia uma mensagem inicial pela primeira vez.
                      </p>
                    </div>
                  )}

                  {selectedNode.type === "keyword" && (
                    <div className="space-y-2">
                      <Label className="text-xs">Palavra-chave Gatilho</Label>
                      <Input
                        value={selectedFlow.trigger_keyword || ""}
                        onChange={(e) =>
                          setSelectedFlow({ ...selectedFlow, trigger_keyword: e.target.value })
                        }
                        placeholder="Ex: crm, comecar, ajuda"
                        className="h-8 text-xs"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Separe por vírgulas para múltiplos gatilhos.
                      </p>
                    </div>
                  )}

                  {selectedNode.type === "text" && (
                    <div className="space-y-1">
                      <Label className="text-xs">Texto da Mensagem</Label>
                      <Textarea
                        value={selectedNode.config.text || ""}
                        onChange={(e) => updateNodeConfig(selectedNode.id, { text: e.target.value })}
                        placeholder="Digite o texto que será enviado pelo robô..."
                        rows={6}
                        className="text-xs"
                      />
                    </div>
                  )}

                  {selectedNode.type === "list" && (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Título Principal</Label>
                        <Input
                          value={selectedNode.config.title || ""}
                          onChange={(e) => updateNodeConfig(selectedNode.id, { title: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Descrição</Label>
                        <Textarea
                          value={selectedNode.config.description || ""}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, { description: e.target.value })
                          }
                          className="text-xs"
                          rows={2}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Texto do Botão</Label>
                        <Input
                          value={selectedNode.config.buttonText || "Ver opções"}
                          onChange={(e) =>
                            updateNodeConfig(selectedNode.id, { buttonText: e.target.value })
                          }
                          className="h-8 text-xs"
                        />
                      </div>

                      {/* Simple Node-options mockup creator */}
                      <div className="space-y-2">
                        <Label className="text-xs">Opções de Menu</Label>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            const opts = selectedNode.config.options || [];
                            const newOpt = {
                              id: `opt_${Date.now()}`,
                              title: `Opção ${opts.length + 1}`,
                              desc: "Descrição rápida",
                            };
                            updateNodeConfig(selectedNode.id, { options: [...opts, newOpt] });
                          }}
                          className="text-[10px] w-full"
                        >
                          <Plus className="mr-1 h-3 w-3" /> Adicionar Linha
                        </Button>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {(selectedNode.config.options || []).map((opt: any, idx: number) => (
                            <div key={opt.id} className="flex gap-1 border rounded p-1.5 bg-muted/10 relative pr-6">
                              <Input
                                value={opt.title}
                                onChange={(e) => {
                                  const opts = [...selectedNode.config.options];
                                  opts[idx].title = e.target.value;
                                  updateNodeConfig(selectedNode.id, { options: opts });
                                }}
                                className="h-6 text-[10px] flex-1"
                              />
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-5 w-5 absolute top-1 right-1 text-muted-foreground hover:text-destructive"
                                onClick={() => {
                                  const opts = selectedNode.config.options.filter((o: any) => o.id !== opt.id);
                                  updateNodeConfig(selectedNode.id, { options: opts });
                                }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedNode.type === "transfer" && (
                    <div className="space-y-2">
                      <Label className="text-xs">Fila / Setor de Destino</Label>
                      <Select defaultValue="general">
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general" className="text-xs">Fila Geral</SelectItem>
                          <SelectItem value="support" className="text-xs">Suporte Técnico</SelectItem>
                          <SelectItem value="sales" className="text-xs">Comercial</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {selectedNode.type === "tag" && (
                    <div className="space-y-2">
                      <Label className="text-xs">Tag a Aplicar</Label>
                      <Select defaultValue="lead">
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="lead" className="text-xs">Novo Lead</SelectItem>
                          <SelectItem value="warm" className="text-xs">Cliente Quente</SelectItem>
                          <SelectItem value="support" className="text-xs">Suporte</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {selectedNode.type === "funnel" && (
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Mover para Etapa</Label>
                      <Select defaultValue="new">
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                        <SelectContent>
                          {PIPELINE_STAGES.map((st) => (
                            <SelectItem key={st.id} value={st.id} className="text-xs">
                              {st.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-72">
                <Settings className="h-8 w-8 mb-2 opacity-30" />
                <p className="text-xs">Selecione um bloco no canvas para configurar suas propriedades.</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
          <Bot className="h-16 w-16 mb-4 animate-bounce text-muted-foreground/60" />
          <p className="text-sm">Nenhum fluxo encontrado. Crie um fluxo inicial para começar!</p>
          <Button onClick={handleCreateFlow} className="mt-4">
            Criar Primeiro Fluxo
          </Button>
        </div>
      )}
    </div>
  );
}
