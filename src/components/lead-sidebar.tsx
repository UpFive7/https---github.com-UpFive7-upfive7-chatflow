import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Briefcase,
  Calendar,
  CheckSquare,
  DollarSign,
  FileText,
  MapPin,
  Plus,
  StickyNote,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";

type Ticket = {
  id: string;
  status: "open" | "pending" | "closed";
  last_message_at: string;
  unread_count: number;
  channel_id: string | null;
  contact: { id: string; name: string | null; phone: string | null; wa_id: string; avatar_url: string | null } | null;
};

type LeadDetails = {
  email: string;
  company: string;
  city: string;
  source: string;
  value: number;
  stage: string;
  assignedTo: string;
  notes: string;
};

type Task = {
  id: string;
  title: string;
  due_date: string | null;
  status: "pending" | "completed";
};

type Note = {
  id: string;
  body: string;
  created_at: string;
};

const PIPELINE_STAGES = [
  { id: "new", name: "Novo Lead", color: "#3b82f6" },
  { id: "contact", name: "Primeiro Contato", color: "#f97316" },
  { id: "qualification", name: "Qualificação", color: "#8b5cf6" },
  { id: "proposal", name: "Proposta Enviada", color: "#ec4899" },
  { id: "negotiation", name: "Negociação", color: "#eab308" },
  { id: "won", name: "Fechado (Ganho)", color: "#10b981" },
  { id: "lost", name: "Perdido", color: "#ef4444" },
];

export function LeadSidebar({ ticket, onClose }: { ticket: Ticket; onClose?: () => void }) {
  const contact = ticket.contact;
  const [details, setDetails] = useState<LeadDetails>({
    email: "",
    company: "",
    city: "",
    source: "WhatsApp Direct",
    value: 0,
    stage: "new",
    assignedTo: "none",
    notes: "",
  });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState("");
  const [notesList, setNotesList] = useState<Note[]>([]);
  const [newNoteBody, setNewNoteBody] = useState("");
  const [saving, setSaving] = useState(false);

  // Load Lead details, tasks, and notes (from Supabase or local storage fallback)
  useEffect(() => {
    if (!contact) return;

    // LocalStorage Fallback Helper to keep data alive on client-side if DB tables aren't migrated
    const localKey = `lead_${contact.id}`;
    const stored = localStorage.getItem(localKey);

    async function loadData() {
      try {
        // Try opportunities
        const { data: opp, error: oppErr } = await supabase
          .from("opportunities" as any)
          .select("*")
          .eq("contact_id", contact.id)
          .maybeSingle();

        // Try tasks
        const { data: dbTasks } = await supabase
          .from("tasks" as any)
          .select("*")
          .eq("contact_id", contact.id);

        // Try notes
        const { data: dbNotes } = await supabase
          .from("notes" as any)
          .select("*")
          .eq("contact_id", contact.id)
          .order("created_at", { ascending: false });

        if (opp) {
          setDetails({
            email: opp.interest ?? "",
            company: opp.notes ?? "",
            city: opp.source ?? "",
            source: opp.source ?? "WhatsApp Direct",
            value: Number(opp.estimated_value) || 0,
            stage: opp.stage_id || "new",
            assignedTo: opp.assigned_user_id || "none",
            notes: opp.notes ?? "",
          });
        } else if (stored) {
          setDetails(JSON.parse(stored));
        }

        if (dbTasks) {
          setTasks(dbTasks as any);
        } else {
          const localTasks = localStorage.getItem(`tasks_${contact.id}`);
          if (localTasks) setTasks(JSON.parse(localTasks));
        }

        if (dbNotes) {
          setNotesList(dbNotes as any);
        } else {
          const localNotes = localStorage.getItem(`notes_${contact.id}`);
          if (localNotes) setNotesList(JSON.parse(localNotes));
        }
      } catch (err) {
        // Fallback silently to local storage on schema error
        if (stored) {
          setDetails(JSON.parse(stored));
        }
        const localTasks = localStorage.getItem(`tasks_${contact.id}`);
        if (localTasks) setTasks(JSON.parse(localTasks));
        const localNotes = localStorage.getItem(`notes_${contact.id}`);
        if (localNotes) setNotesList(JSON.parse(localNotes));
      }
    }

    loadData();
  }, [contact]);

  async function handleSaveDetails() {
    if (!contact) return;
    setSaving(true);
    try {
      const localKey = `lead_${contact.id}`;
      localStorage.setItem(localKey, JSON.stringify(details));

      // Try database upsert
      const opportunityData = {
        contact_id: contact.id,
        title: contact.name || contact.phone || contact.wa_id,
        estimated_value: details.value,
        stage_id: details.stage,
        interest: details.email, // using interest for email fallback
        notes: details.company, // using notes for company fallback
        source: details.source,
        assigned_user_id: details.assignedTo !== "none" ? details.assignedTo : null,
        company_id: ticket.company_id || "00000000-0000-0000-0000-000000000000",
      };

      await supabase
        .from("opportunities" as any)
        .upsert(opportunityData, { onConflict: "contact_id" });

      toast.success("Ficha do lead atualizada!");
    } catch (e) {
      // Worked on LocalStorage fallback
      toast.success("Dados salvos localmente!");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!contact || !newTaskTitle.trim()) return;

    const newTask: Task = {
      id: crypto.randomUUID(),
      title: newTaskTitle.trim(),
      due_date: newTaskDate || null,
      status: "pending",
    };

    const updatedTasks = [...tasks, newTask];
    setTasks(updatedTasks);
    localStorage.setItem(`tasks_${contact.id}`, JSON.stringify(updatedTasks));
    setNewTaskTitle("");
    setNewTaskDate("");

    try {
      await supabase.from("tasks" as any).insert({
        id: newTask.id,
        contact_id: contact.id,
        title: newTask.title,
        due_date: newTask.due_date,
        status: newTask.status,
        company_id: ticket.company_id,
      });
      toast.success("Tarefa adicionada!");
    } catch {
      toast.success("Tarefa criada!");
    }
  }

  async function handleToggleTask(taskId: string, currentStatus: "pending" | "completed") {
    if (!contact) return;
    const newStatus = currentStatus === "pending" ? "completed" : "pending";
    const updated = tasks.map((t) => (t.id === taskId ? { ...t, status: newStatus as any } : t));
    setTasks(updated);
    localStorage.setItem(`tasks_${contact.id}`, JSON.stringify(updated));

    try {
      await supabase
        .from("tasks" as any)
        .update({ status: newStatus })
        .eq("id", taskId);
    } catch {}
  }

  async function handleDeleteTask(taskId: string) {
    if (!contact) return;
    const updated = tasks.filter((t) => t.id !== taskId);
    setTasks(updated);
    localStorage.setItem(`tasks_${contact.id}`, JSON.stringify(updated));

    try {
      await supabase.from("tasks" as any).delete().eq("id", taskId);
    } catch {}
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!contact || !newNoteBody.trim()) return;

    const newNote: Note = {
      id: crypto.randomUUID(),
      body: newNoteBody.trim(),
      created_at: new Date().toISOString(),
    };

    const updatedNotes = [newNote, ...notesList];
    setNotesList(updatedNotes);
    localStorage.setItem(`notes_${contact.id}`, JSON.stringify(updatedNotes));
    setNewNoteBody("");

    try {
      await supabase.from("notes" as any).insert({
        id: newNote.id,
        contact_id: contact.id,
        body: newNote.body,
        company_id: ticket.company_id,
      });
      toast.success("Observação adicionada!");
    } catch {
      toast.success("Anotação adicionada!");
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!contact) return;
    const updated = notesList.filter((n) => n.id !== noteId);
    setNotesList(updated);
    localStorage.setItem(`notes_${contact.id}`, JSON.stringify(updated));

    try {
      await supabase.from("notes" as any).delete().eq("id", noteId);
    } catch {}
  }

  if (!contact) return null;

  return (
    <div className="flex h-full w-80 shrink-0 flex-col border-l bg-card text-card-foreground">
      <div className="flex h-14 items-center justify-between border-b px-4">
        <h2 className="text-sm font-semibold tracking-tight">Ficha do Lead</h2>
        {onClose && (
          <Button variant="ghost" size="sm" onClick={onClose}>
            Fechar
          </Button>
        )}
      </div>

      <Tabs defaultValue="info" className="flex flex-1 flex-col">
        <TabsList className="grid w-full grid-cols-3 border-b bg-transparent p-0 rounded-none h-10">
          <TabsTrigger
            value="info"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
          >
            Info
          </TabsTrigger>
          <TabsTrigger
            value="tasks"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
          >
            Tarefas
          </TabsTrigger>
          <TabsTrigger
            value="notes"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
          >
            Notas
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="flex-1">
          {/* Info Tab */}
          <TabsContent value="info" className="p-4 space-y-4 m-0">
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">E-mail</Label>
                <Input
                  type="email"
                  value={details.email}
                  onChange={(e) => setDetails({ ...details, email: e.target.value })}
                  placeholder="exemplo@email.com"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Empresa</Label>
                <Input
                  value={details.company}
                  onChange={(e) => setDetails({ ...details, company: e.target.value })}
                  placeholder="Nome da empresa"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Cidade</Label>
                <Input
                  value={details.city}
                  onChange={(e) => setDetails({ ...details, city: e.target.value })}
                  placeholder="Ex: São Paulo - SP"
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Origem do Lead</Label>
                <Input
                  value={details.source}
                  onChange={(e) => setDetails({ ...details, source: e.target.value })}
                  placeholder="WhatsApp, Facebook, Site..."
                  className="h-8 text-xs"
                />
              </div>

              <Separator className="my-2" />

              <div className="space-y-1">
                <Label className="text-xs flex items-center justify-between">
                  <span>Valor Oportunidade</span>
                  <span className="text-muted-foreground">R$</span>
                </Label>
                <Input
                  type="number"
                  value={details.value}
                  onChange={(e) => setDetails({ ...details, value: Number(e.target.value) || 0 })}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Etapa do Funil</Label>
                <Select
                  value={details.stage}
                  onValueChange={(val) => setDetails({ ...details, stage: val })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PIPELINE_STAGES.map((st) => (
                      <SelectItem key={st.id} value={st.id} className="text-xs">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: st.color }}
                          />
                          {st.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Responsável</Label>
                <Select
                  value={details.assignedTo}
                  onValueChange={(val) => setDetails({ ...details, assignedTo: val })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">Sem responsável</SelectItem>
                    <SelectItem value="me" className="text-xs">Minha Conta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              className="w-full text-xs"
              size="sm"
              disabled={saving}
              onClick={handleSaveDetails}
            >
              {saving ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </TabsContent>

          {/* Tasks Tab */}
          <TabsContent value="tasks" className="p-4 space-y-4 m-0">
            <form onSubmit={handleAddTask} className="space-y-2 border rounded-lg p-2.5 bg-muted/20">
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">Nova Tarefa</Label>
                <Input
                  required
                  placeholder="Ligar amanhã, Enviar proposta..."
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">Prazo</Label>
                <Input
                  type="date"
                  value={newTaskDate}
                  onChange={(e) => setNewTaskDate(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" className="w-full text-xs">
                <Plus className="mr-1 h-3.5 w-3.5" /> Adicionar
              </Button>
            </form>

            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">Nenhuma tarefa cadastrada.</p>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-start justify-between gap-2 rounded border p-2 text-xs bg-muted/40 hover:bg-muted/60 transition-colors"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={task.status === "completed"}
                        onChange={() => handleToggleTask(task.id, task.status)}
                        className="mt-0.5 h-3.5 w-3.5 cursor-pointer rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <div className="min-w-0">
                        <p className={task.status === "completed" ? "line-through text-muted-foreground" : "font-medium"}>
                          {task.title}
                        </p>
                        {task.due_date && (
                          <span className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            {new Date(task.due_date).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => handleDeleteTask(task.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          {/* Notes Tab */}
          <TabsContent value="notes" className="p-4 space-y-4 m-0">
            <form onSubmit={handleAddNote} className="space-y-2">
              <Textarea
                required
                placeholder="Escreva uma observação interna sobre o lead..."
                value={newNoteBody}
                onChange={(e) => setNewNoteBody(e.target.value)}
                rows={2}
                className="text-xs resize-none"
              />
              <Button type="submit" size="sm" className="w-full text-xs">
                <StickyNote className="mr-1 h-3.5 w-3.5" /> Adicionar Anotação
              </Button>
            </form>

            <Separator />

            <div className="space-y-3">
              {notesList.length === 0 ? (
                <p className="text-center text-xs text-muted-foreground py-6">Nenhuma anotação.</p>
              ) : (
                notesList.map((note) => (
                  <div key={note.id} className="rounded border p-2 text-xs bg-muted/30 relative">
                    <p className="whitespace-pre-wrap pr-6 text-foreground/80">{note.body}</p>
                    <span className="text-[9px] text-muted-foreground block mt-1">
                      {new Date(note.created_at).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      className="absolute top-2 right-2 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteNote(note.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  );
}
