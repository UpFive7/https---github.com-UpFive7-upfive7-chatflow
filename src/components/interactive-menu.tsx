import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  sendWhatsappButtons,
  sendWhatsappCarousel,
  sendWhatsappList,
} from "@/lib/whatsapp.functions";

export function InteractiveMenu({ ticketId }: { ticketId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="icon" title="Mensagem interativa">
          <LayoutGrid className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Mensagem interativa</DialogTitle></DialogHeader>
        <Tabs defaultValue="buttons">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="buttons">Botões</TabsTrigger>
            <TabsTrigger value="list">Lista</TabsTrigger>
            <TabsTrigger value="carousel">Carrossel</TabsTrigger>
          </TabsList>
          <TabsContent value="buttons" className="pt-3">
            <ButtonsForm ticketId={ticketId} onSent={() => setOpen(false)} />
          </TabsContent>
          <TabsContent value="list" className="pt-3">
            <ListForm ticketId={ticketId} onSent={() => setOpen(false)} />
          </TabsContent>
          <TabsContent value="carousel" className="pt-3">
            <CarouselForm ticketId={ticketId} onSent={() => setOpen(false)} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

type BtnType = "reply" | "copy" | "url" | "call" | "pix";
type BtnDraft = {
  type: BtnType;
  displayText: string;
  id?: string;
  url?: string;
  phoneNumber?: string;
  copyCode?: string;
  key?: string;
  keyType?: "cpf" | "cnpj" | "email" | "phone" | "random";
  name?: string;
  currency?: string;
};

function useInvalidate(ticketId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["messages", ticketId] });
    qc.invalidateQueries({ queryKey: ["tickets"] });
  };
}

function ButtonsForm({ ticketId, onSent }: { ticketId: string; onSent: () => void }) {
  const invalidate = useInvalidate(ticketId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [footer, setFooter] = useState("");
  const [buttons, setButtons] = useState<BtnDraft[]>([{ type: "reply", displayText: "" }]);
  const [busy, setBusy] = useState(false);

  function update(i: number, patch: Partial<BtnDraft>) {
    setButtons((b) => b.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  }
  function add() {
    if (buttons.some((b) => b.type === "pix")) return toast.error("PIX deve ser enviado sozinho");
    if (buttons.length >= 3) return toast.error("Máximo 3 botões");
    const baseType = buttons[0]?.type === "reply" ? "reply" : "copy";
    setButtons((b) => [...b, { type: baseType, displayText: "" }]);
  }

  async function submit() {
    setBusy(true);
    try {
      const cleaned = buttons.map((b) => {
        const out: BtnDraft = { type: b.type, displayText: b.displayText };
        if (b.type === "reply") out.id = b.id;
        if (b.type === "url") out.url = b.url;
        if (b.type === "call") out.phoneNumber = b.phoneNumber;
        if (b.type === "copy") out.copyCode = b.copyCode;
        if (b.type === "pix") {
          out.key = b.key; out.keyType = b.keyType; out.name = b.name; out.currency = b.currency || "BRL";
        }
        return out;
      });
      const r = await sendWhatsappButtons({ data: { ticketId, title, description, footer, buttons: cleaned } });
      if (!r.ok) throw new Error(r.error);
      if (r.warning) toast.warning(r.warning); else toast.success("Enviado");
      invalidate(); onSent();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <Field label="Título"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Descrição"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></Field>
      <Field label="Rodapé"><Input value={footer} onChange={(e) => setFooter(e.target.value)} /></Field>
      <Separator />
      <div className="space-y-2">
        {buttons.map((b, i) => (
          <div key={i} className="rounded border p-2 space-y-2">
            <div className="flex gap-2">
              <Select value={b.type} onValueChange={(v) => update(i, { type: v as BtnType })}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reply">Resposta</SelectItem>
                  <SelectItem value="url">Link</SelectItem>
                  <SelectItem value="call">Ligar</SelectItem>
                  <SelectItem value="copy">Copiar</SelectItem>
                  <SelectItem value="pix">PIX</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Texto do botão" value={b.displayText} onChange={(e) => update(i, { displayText: e.target.value })} />
              <Button type="button" size="icon" variant="ghost" onClick={() => setButtons((bs) => bs.filter((_, idx) => idx !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {b.type === "reply" && <Input placeholder="ID/payload (opcional)" value={b.id ?? ""} onChange={(e) => update(i, { id: e.target.value })} />}
            {b.type === "url" && <Input placeholder="https://..." value={b.url ?? ""} onChange={(e) => update(i, { url: e.target.value })} />}
            {b.type === "call" && <Input placeholder="+5511999999999" value={b.phoneNumber ?? ""} onChange={(e) => update(i, { phoneNumber: e.target.value })} />}
            {b.type === "copy" && <Input placeholder="Código a copiar" value={b.copyCode ?? ""} onChange={(e) => update(i, { copyCode: e.target.value })} />}
            {b.type === "pix" && (
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Chave PIX" value={b.key ?? ""} onChange={(e) => update(i, { key: e.target.value })} />
                <Select value={b.keyType} onValueChange={(v) => update(i, { keyType: v as BtnDraft["keyType"] })}>
                  <SelectTrigger><SelectValue placeholder="Tipo" /></SelectTrigger>
                  <SelectContent>
                    {["cpf", "cnpj", "email", "phone", "random"].map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Nome recebedor" value={b.name ?? ""} onChange={(e) => update(i, { name: e.target.value })} />
                <Input placeholder="Moeda (BRL)" value={b.currency ?? ""} onChange={(e) => update(i, { currency: e.target.value })} />
              </div>
            )}
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={add}><Plus className="mr-1 h-3 w-3" /> Botão</Button>
      </div>
      <Button className="w-full" disabled={busy || !title || !description || !footer} onClick={submit}>
        {busy ? "Enviando..." : "Enviar"}
      </Button>
      <p className="text-[11px] text-muted-foreground">
        Dica: misturar "Resposta" com CTA (Link/Ligar/Copiar) pode não aparecer no WhatsApp Web. PIX deve ir sozinho.
      </p>
    </div>
  );
}

function ListForm({ ticketId, onSent }: { ticketId: string; onSent: () => void }) {
  const invalidate = useInvalidate(ticketId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [footerText, setFooterText] = useState("");
  const [buttonText, setButtonText] = useState("Ver opções");
  const [sections, setSections] = useState([{ title: "", rows: [{ title: "", description: "", rowId: "" }] }]);
  const [busy, setBusy] = useState(false);

  function updateRow(si: number, ri: number, patch: any) {
    setSections((s) => s.map((sec, i) => i !== si ? sec : { ...sec, rows: sec.rows.map((r, j) => j === ri ? { ...r, ...patch } : r) }));
  }
  function addRow(si: number) {
    setSections((s) => s.map((sec, i) => i !== si ? sec : { ...sec, rows: [...sec.rows, { title: "", description: "", rowId: "" }] }));
  }
  function addSection() { setSections((s) => [...s, { title: "", rows: [{ title: "", description: "", rowId: "" }] }]); }

  async function submit() {
    setBusy(true);
    try {
      const cleanSections = sections.map((s) => ({
        title: s.title || undefined,
        rows: s.rows.filter((r) => r.title).map((r) => ({
          title: r.title, description: r.description || undefined, rowId: r.rowId || undefined,
        })),
      })).filter((s) => s.rows.length > 0);
      const r = await sendWhatsappList({ data: { ticketId, title, description, footerText, buttonText, sections: cleanSections } });
      if (!r.ok) throw new Error(r.error);
      if (r.warning) toast.warning(r.warning); else toast.success("Enviado");
      invalidate(); onSent();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <Field label="Título"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label="Descrição"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Rodapé"><Input value={footerText} onChange={(e) => setFooterText(e.target.value)} /></Field>
        <Field label="Texto do botão"><Input value={buttonText} onChange={(e) => setButtonText(e.target.value)} /></Field>
      </div>
      <Separator />
      {sections.map((sec, si) => (
        <div key={si} className="rounded border p-2 space-y-2">
          <Input placeholder="Título da seção" value={sec.title} onChange={(e) => setSections((s) => s.map((x, i) => i === si ? { ...x, title: e.target.value } : x))} />
          {sec.rows.map((row, ri) => (
            <div key={ri} className="grid grid-cols-3 gap-2">
              <Input placeholder="Item" value={row.title} onChange={(e) => updateRow(si, ri, { title: e.target.value })} />
              <Input placeholder="Descrição" value={row.description} onChange={(e) => updateRow(si, ri, { description: e.target.value })} />
              <Input placeholder="ID (opcional)" value={row.rowId} onChange={(e) => updateRow(si, ri, { rowId: e.target.value })} />
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => addRow(si)}><Plus className="mr-1 h-3 w-3" /> Linha</Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={addSection}><Plus className="mr-1 h-3 w-3" /> Seção</Button>
      <Button className="w-full" disabled={busy || !title || !description || !footerText || !buttonText} onClick={submit}>
        {busy ? "Enviando..." : "Enviar"}
      </Button>
    </div>
  );
}

type CardBtnType = "REPLY" | "URL" | "CALL" | "COPY";
type CardDraft = {
  title: string; subtitle: string; imageUrl: string; videoUrl: string;
  bodyText: string; footer: string;
  buttons: { type: CardBtnType; displayText: string; id?: string; copyCode?: string }[];
};

function CarouselForm({ ticketId, onSent }: { ticketId: string; onSent: () => void }) {
  const invalidate = useInvalidate(ticketId);
  const [body, setBody] = useState("");
  const [footer, setFooter] = useState("");
  const [cards, setCards] = useState<CardDraft[]>([emptyCard()]);
  const [busy, setBusy] = useState(false);

  function emptyCard(): CardDraft {
    return { title: "", subtitle: "", imageUrl: "", videoUrl: "", bodyText: "", footer: "", buttons: [] };
  }
  function updateCard(i: number, patch: Partial<CardDraft>) {
    setCards((c) => c.map((x, idx) => idx === i ? { ...x, ...patch } : x));
  }
  function addBtn(i: number) {
    setCards((c) => c.map((x, idx) => idx !== i ? x : { ...x, buttons: [...x.buttons, { type: "REPLY", displayText: "" }] }));
  }
  function updateBtn(i: number, bi: number, patch: any) {
    setCards((c) => c.map((x, idx) => idx !== i ? x : { ...x, buttons: x.buttons.map((b, j) => j === bi ? { ...b, ...patch } : b) }));
  }

  async function submit() {
    setBusy(true);
    try {
      const cleanCards = cards.map((c) => ({
        header: {
          title: c.title || undefined,
          subtitle: c.subtitle || undefined,
          imageUrl: c.imageUrl || undefined,
          videoUrl: c.videoUrl || undefined,
        },
        body: { text: c.bodyText },
        footer: c.footer || undefined,
        buttons: c.buttons.length ? c.buttons.map((b) => ({
          type: b.type, displayText: b.displayText,
          id: b.id || undefined, copyCode: b.copyCode || undefined,
        })) : undefined,
      }));
      const r = await sendWhatsappCarousel({ data: { ticketId, body, footer: footer || undefined, cards: cleanCards } });
      if (!r.ok) throw new Error(r.error);
      if (r.warning) toast.warning(r.warning); else toast.success("Enviado");
      invalidate(); onSent();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <Field label="Texto principal"><Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} /></Field>
      <Field label="Rodapé (opcional)"><Input value={footer} onChange={(e) => setFooter(e.target.value)} /></Field>
      <Separator />
      <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
        {cards.map((c, i) => (
          <div key={i} className="rounded border p-2 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Cartão {i + 1}</span>
              {cards.length > 1 && (
                <Button type="button" size="icon" variant="ghost" onClick={() => setCards((cs) => cs.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Título" value={c.title} onChange={(e) => updateCard(i, { title: e.target.value })} />
              <Input placeholder="Subtítulo" value={c.subtitle} onChange={(e) => updateCard(i, { subtitle: e.target.value })} />
            </div>
            <Input placeholder="URL da imagem" value={c.imageUrl} onChange={(e) => updateCard(i, { imageUrl: e.target.value })} />
            <Input placeholder="URL do vídeo (opcional)" value={c.videoUrl} onChange={(e) => updateCard(i, { videoUrl: e.target.value })} />
            <Textarea placeholder="Texto do cartão" value={c.bodyText} onChange={(e) => updateCard(i, { bodyText: e.target.value })} rows={2} />
            <Input placeholder="Rodapé do cartão" value={c.footer} onChange={(e) => updateCard(i, { footer: e.target.value })} />
            {c.buttons.map((b, bi) => (
              <div key={bi} className="flex gap-2">
                <Select value={b.type} onValueChange={(v) => updateBtn(i, bi, { type: v as CardBtnType })}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["REPLY", "URL", "CALL", "COPY"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Texto" value={b.displayText} onChange={(e) => updateBtn(i, bi, { displayText: e.target.value })} />
                {b.type === "COPY" ? (
                  <Input placeholder="Código" value={b.copyCode ?? ""} onChange={(e) => updateBtn(i, bi, { copyCode: e.target.value })} />
                ) : (
                  <Input placeholder={b.type === "URL" ? "URL (em id)" : b.type === "CALL" ? "Telefone (em id)" : "ID/payload"} value={b.id ?? ""} onChange={(e) => updateBtn(i, bi, { id: e.target.value })} />
                )}
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => addBtn(i)} disabled={c.buttons.length >= 3}>
              <Plus className="mr-1 h-3 w-3" /> Botão
            </Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => setCards((c) => [...c, emptyCard()])} disabled={cards.length >= 10}>
        <Plus className="mr-1 h-3 w-3" /> Cartão
      </Button>
      <Button className="w-full" disabled={busy || !body || cards.some((c) => !c.bodyText)} onClick={submit}>
        {busy ? "Enviando..." : "Enviar"}
      </Button>
      <p className="text-[11px] text-muted-foreground">
        Evite misturar botões REPLY com CTA (URL/CALL/COPY) no mesmo cartão — pode não aparecer no WhatsApp Web.
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
