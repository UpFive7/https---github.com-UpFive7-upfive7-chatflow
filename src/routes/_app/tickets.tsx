import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Search, MessageSquare, Paperclip, Image as ImageIcon, Film, FileText, Mic, Sticker, Briefcase } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { sendWhatsappMessage, sendWhatsappMedia, sendWhatsappSticker } from "@/lib/whatsapp.functions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { ContactAvatar, ContactInfoPopover } from "@/components/contact-info";
import { InteractiveMenu } from "@/components/interactive-menu";
import { LeadSidebar } from "@/components/lead-sidebar";

export const Route = createFileRoute("/_app/tickets")({
  component: TicketsPage,
  validateSearch: (s: Record<string, unknown>) => ({ id: typeof s.id === "string" ? s.id : undefined }),
});

type Ticket = {
  id: string;
  status: "open" | "pending" | "closed";
  last_message_at: string;
  unread_count: number;
  channel_id: string | null;
  contact: { id: string; name: string | null; phone: string | null; wa_id: string; avatar_url: string | null } | null;
  last_message?: { body: string | null; direction: "inbound" | "outbound"; media_type: string | null } | null;
};

type Message = {
  id: string;
  body: string | null;
  direction: "inbound" | "outbound";
  created_at: string;
  media_url: string | null;
  media_type: string | null;
  sent_by_user_id: string | null;
};

function formatListTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Ontem";
  return d.toLocaleDateString([], { day: "2-digit", month: "2-digit" });
}

function formatDayHeader(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Hoje";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Ontem";
  return d.toLocaleDateString();
}

function previewText(m: Ticket["last_message"]) {
  if (!m) return "";
  if (m.body) return m.body;
  if (m.media_type === "image") return "📷 Imagem";
  if (m.media_type === "video") return "🎥 Vídeo";
  if (m.media_type === "audio") return "🎙️ Áudio";
  if (m.media_type === "document") return "📄 Documento";
  if (m.media_type === "sticker") return "🩷 Sticker";
  return "";
}

function TicketsPage() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [showSidebar, setShowSidebar] = useState(true);
  const qc = useQueryClient();

  const ticketsQuery = useQuery({
    queryKey: ["tickets"],
    queryFn: async (): Promise<Ticket[]> => {
      const { data, error } = await supabase
        .from("tickets")
        .select("id,status,last_message_at,unread_count,channel_id,contact:contacts(id,name,phone,wa_id,avatar_url)")
        .order("last_message_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const tickets = (data ?? []) as unknown as Ticket[];
      // Buscar prévia da última mensagem por ticket (em paralelo, bem rápido pois é por índice)
      const previews = await Promise.all(
        tickets.map(async (t) => {
          const { data: m } = await supabase
            .from("messages")
            .select("body,direction,media_type")
            .eq("ticket_id", t.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          return { id: t.id, last_message: m };
        }),
      );
      const map = new Map(previews.map((p) => [p.id, p.last_message]));
      return tickets.map((t) => ({ ...t, last_message: map.get(t.id) ?? null }));
    },
  });

  // Realtime is wired globally in src/routes/_app.tsx (useRealtimeMessages)

  const tickets = ticketsQuery.data ?? [];
  const filtered = useMemo(() => {
    if (!search) return tickets;
    const s = search.toLowerCase();
    return tickets.filter(
      (t) => t.contact?.name?.toLowerCase().includes(s) || t.contact?.phone?.includes(s),
    );
  }, [tickets, search]);

  const selected = tickets.find((t) => t.id === id) ?? null;

  return (
    <div className="flex h-screen">
      {/* List */}
      <div className="flex w-80 flex-col border-r">
        <div className="flex h-14 items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border-0 shadow-none focus-visible:ring-0"
          />
        </div>
        <ScrollArea className="flex-1">
          {ticketsQuery.isLoading && (
            <p className="p-4 text-sm text-muted-foreground">Carregando...</p>
          )}
          {!ticketsQuery.isLoading && filtered.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              Nenhum atendimento ainda. Mensagens recebidas no WhatsApp aparecerão aqui.
            </div>
          )}
          {filtered.map((t) => {
            const preview = previewText(t.last_message);
            return (
              <button
                key={t.id}
                onClick={() => navigate({ to: "/tickets", search: { id: t.id } })}
                className={cn(
                  "flex w-full items-start gap-3 border-b px-3 py-3 text-left transition-colors hover:bg-accent",
                  id === t.id && "bg-accent",
                )}
              >
                <ContactAvatar contact={t.contact} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">
                      {t.contact?.name || t.contact?.phone || t.contact?.wa_id}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatListTime(t.last_message_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {t.last_message?.direction === "outbound" && (
                        <span className="mr-1 text-foreground/60">Você:</span>
                      )}
                      {preview || "—"}
                    </span>
                    {t.unread_count > 0 ? (
                      <Badge className="h-5 min-w-5 rounded-full px-1.5 text-[10px]">
                        {t.unread_count}
                      </Badge>
                    ) : (
                      t.status !== "open" && (
                        <Badge variant="secondary" className="text-[10px]">
                          {t.status}
                        </Badge>
                      )
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </ScrollArea>
      </div>

      {/* Conversation */}
      <div className="flex flex-1 flex-col bg-muted/30 min-w-0">
        {selected ? (
          <Conversation
            ticket={selected}
            showSidebar={showSidebar}
            setShowSidebar={setShowSidebar}
          />
        ) : (
          <EmptyState />
        )}
      </div>

      {selected && showSidebar && (
        <LeadSidebar ticket={selected} onClose={() => setShowSidebar(false)} />
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-muted-foreground">
      <MessageSquare className="mb-3 h-12 w-12 opacity-40" />
      <p>Selecione uma conversa</p>
    </div>
  );
}

function Conversation({
  ticket,
  showSidebar,
  setShowSidebar,
}: {
  ticket: Ticket;
  showSidebar: boolean;
  setShowSidebar: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const msgsQuery = useQuery({
    queryKey: ["messages", ticket.id],
    queryFn: async (): Promise<Message[]> => {
      const { data, error } = await supabase
        .from("messages")
        .select("id,body,direction,created_at,media_url,media_type,sent_by_user_id")
        .eq("ticket_id", ticket.id)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgsQuery.data]);

  // Mark read when opening
  useEffect(() => {
    if (ticket.unread_count > 0) {
      supabase.from("tickets").update({ unread_count: 0 }).eq("id", ticket.id).then(() => {
        qc.invalidateQueries({ queryKey: ["tickets"] });
      });
    }
  }, [ticket.id, ticket.unread_count, qc]);

  const send = useMutation({
    mutationFn: async () => {
      if (!text.trim()) return;
      const res = await sendWhatsappMessage({ data: { ticketId: ticket.id, body: text.trim() } });
      if (!res.ok) throw new Error(res.error ?? "Falha ao enviar");
    },
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: ["messages", ticket.id] });
      qc.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <div className="flex h-14 items-center justify-between gap-3 border-b bg-background px-4">
        <div className="flex min-w-0 items-center gap-3">
          <ContactAvatar contact={ticket.contact} size={36} />
          <div className="min-w-0">
            <div className="truncate font-medium">{ticket.contact?.name || ticket.contact?.phone}</div>
            <div className="truncate text-xs text-muted-foreground">{ticket.contact?.wa_id}</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {ticket.contact && (
            <ContactInfoPopover contact={ticket.contact} channelId={ticket.channel_id} />
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setShowSidebar(!showSidebar)}
            title="Ver ficha do lead"
            className="h-8 w-8"
          >
            <Briefcase className="h-4 w-4 text-muted-foreground" />
          </Button>
          <StatusActions ticket={ticket} />
        </div>
      </div>


      <ScrollArea className="flex-1 px-4 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {(() => {
            const msgs = msgsQuery.data ?? [];
            const out: React.ReactNode[] = [];
            let lastDay = "";
            for (const m of msgs) {
              const day = new Date(m.created_at).toDateString();
              if (day !== lastDay) {
                lastDay = day;
                out.push(
                  <div key={`d-${day}`} className="my-2 flex justify-center">
                    <span className="rounded-full bg-background px-3 py-1 text-[11px] text-muted-foreground shadow-sm">
                      {formatDayHeader(m.created_at)}
                    </span>
                  </div>,
                );
              }
              const viaMobile = m.direction === "outbound" && !m.sent_by_user_id;
              out.push(
                <div
                  key={m.id}
                  className={cn(
                    "max-w-[75%] rounded-lg px-3 py-2 text-sm shadow-sm",
                    m.direction === "outbound"
                      ? cn("ml-auto bg-primary text-primary-foreground", viaMobile && "bg-primary/80")
                      : "bg-background",
                  )}
                >
                  {m.media_url && <MediaPreview url={m.media_url} type={m.media_type} />}
                  {m.body && <div className="whitespace-pre-wrap break-words">{m.body}</div>}
                  <div
                    className={cn(
                      "mt-1 flex items-center justify-end gap-1 text-[10px]",
                      m.direction === "outbound" ? "text-primary-foreground/70" : "text-muted-foreground",
                    )}
                  >
                    {viaMobile && <span className="italic">via celular</span>}
                    <span>
                      {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>,
              );
            }
            return out;
          })()}
          <div ref={endRef} />
        </div>
      </ScrollArea>


      <form
        onSubmit={(e) => {
          e.preventDefault();
          send.mutate();
        }}
        className="flex items-end gap-2 border-t bg-background p-3"
      >
        <AttachMenu ticketId={ticket.id} />
        <InteractiveMenu ticketId={ticket.id} />
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Mensagem..."
          rows={1}
          className="min-h-10 resize-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send.mutate();
            }
          }}
        />
        <Button type="submit" disabled={send.isPending || !text.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </>
  );
}

function MediaPreview({ url, type }: { url: string; type: string | null }) {
  const t = (type ?? "").toLowerCase();
  if (t === "image" || t === "sticker") {
    return <img src={url} alt="" className="mb-1 max-h-64 rounded" />;
  }
  if (t === "video") {
    return <video src={url} controls className="mb-1 max-h-64 rounded" />;
  }
  if (t === "audio") {
    return <audio src={url} controls className="mb-1 w-full" />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mb-1 flex items-center gap-2 underline">
      <FileText className="h-4 w-4" /> Abrir arquivo
    </a>
  );
}

type MediaKind = "image" | "video" | "document" | "audio" | "sticker";

function detectKind(file: File): MediaKind {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) {
    if (mime === "image/webp" && file.size < 100 * 1024) return "sticker";
    return "image";
  }
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

function AttachMenu({ ticketId }: { ticketId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [forcedKind, setForcedKind] = useState<MediaKind | null>(null);
  const [caption, setCaption] = useState("");
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const kind: MediaKind = forcedKind ?? (file ? detectKind(file) : "image");

  function reset() {
    setFile(null); setForcedKind(null); setCaption(""); setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function uploadAndSend(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setPending(true);
    setProgress("Enviando arquivo...");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada");
      const safeName = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${user.id}/${ticketId}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from("whatsapp-media")
        .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (upErr) throw upErr;
      const { data: signed, error: sErr } = await supabase.storage
        .from("whatsapp-media")
        .createSignedUrl(path, 60 * 60 * 24 * 7);
      if (sErr || !signed?.signedUrl) throw sErr ?? new Error("Falha ao gerar URL");
      const url = signed.signedUrl;

      setProgress("Enviando no WhatsApp...");
      const res = kind === "sticker"
        ? await sendWhatsappSticker({ data: { ticketId, url } })
        : await sendWhatsappMedia({
            data: {
              ticketId, url, type: kind,
              caption: caption || undefined,
              filename: kind === "document" ? file.name : undefined,
            },
          });
      if (!res.ok) throw new Error(res.error);
      // sent
      toast.success("Enviado");
      reset();
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["messages", ticketId] });
      qc.invalidateQueries({ queryKey: ["tickets"] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally { setPending(false); setProgress(null); }
  }

  const kinds: { value: MediaKind; label: string; icon: React.ReactNode }[] = [
    { value: "image", label: "Imagem", icon: <ImageIcon className="h-4 w-4" /> },
    { value: "video", label: "Vídeo", icon: <Film className="h-4 w-4" /> },
    { value: "document", label: "Documento", icon: <FileText className="h-4 w-4" /> },
    { value: "audio", label: "Áudio", icon: <Mic className="h-4 w-4" /> },
    { value: "sticker", label: "Sticker", icon: <Sticker className="h-4 w-4" /> },
  ];

  const acceptMap: Record<MediaKind, string> = {
    image: "image/*",
    video: "video/*",
    audio: "audio/*",
    sticker: "image/webp,image/png",
    document: "*/*",
  };

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" title="Anexar mídia">
          <Paperclip className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <form onSubmit={uploadAndSend} className="space-y-3">
          <div className="grid grid-cols-5 gap-1">
            {kinds.map((k) => (
              <Button
                key={k.value}
                type="button"
                variant={kind === k.value ? "default" : "outline"}
                size="icon"
                title={k.label}
                onClick={() => { setForcedKind(k.value); inputRef.current?.click(); }}
              >
                {k.icon}
              </Button>
            ))}
          </div>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept={acceptMap[kind]}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (f && f.size > 64 * 1024 * 1024) {
                toast.error("Arquivo maior que 64 MB");
                e.target.value = "";
                return;
              }
              setFile(f);
            }}
          />
          {!file ? (
            <Button type="button" variant="outline" className="w-full" onClick={() => inputRef.current?.click()}>
              <Paperclip className="mr-2 h-4 w-4" /> Escolher arquivo
            </Button>
          ) : (
            <div className="space-y-2">
              <div className="rounded border bg-muted/40 px-2 py-1 text-xs">
                <div className="truncate font-medium">{file.name}</div>
                <div className="text-muted-foreground">
                  {(file.size / 1024).toFixed(0)} KB · {kind}
                </div>
              </div>
              {kind !== "sticker" && kind !== "audio" && (
                <div className="space-y-1">
                  <Label className="text-xs">Legenda (opcional)</Label>
                  <Input value={caption} onChange={(e) => setCaption(e.target.value)} />
                </div>
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={pending}>
                  Trocar
                </Button>
                <Button type="submit" className="flex-1" disabled={pending}>
                  {pending ? (progress ?? "Enviando...") : "Enviar"}
                </Button>
              </div>
            </div>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}

function StatusActions({ ticket }: { ticket: Ticket }) {
  const qc = useQueryClient();
  async function setStatus(status: "open" | "pending" | "closed") {
    const { error } = await supabase.from("tickets").update({ status }).eq("id", ticket.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["tickets"] });
    toast.success(`Status: ${status}`);
  }
  return (
    <div className="flex gap-1">
      <Button size="sm" variant={ticket.status === "pending" ? "default" : "outline"} onClick={() => setStatus("pending")}>
        Pendente
      </Button>
      <Button size="sm" variant={ticket.status === "closed" ? "default" : "outline"} onClick={() => setStatus("closed")}>
        Fechar
      </Button>
    </div>
  );
}
