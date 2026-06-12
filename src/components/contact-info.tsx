import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Ban, CheckCircle2, Info, Loader2, RefreshCw, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import {
  blockContact,
  unblockContact,
  fetchProfile,
  fetchProfilePicture,
} from "@/lib/profile.functions";

type Contact = {
  id: string;
  name: string | null;
  phone: string | null;
  wa_id: string;
  avatar_url: string | null;
};

export function ContactAvatar({ contact, size = 40 }: { contact: Contact | null; size?: number }) {
  const initials = (contact?.name || contact?.phone || contact?.wa_id || "?").slice(0, 2).toUpperCase();
  return (
    <Avatar style={{ height: size, width: size }}>
      {contact?.avatar_url ? <AvatarImage src={contact.avatar_url} alt={contact?.name ?? ""} /> : null}
      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
    </Avatar>
  );
}

export function ContactInfoPopover({
  contact,
  channelId,
}: {
  contact: Contact;
  channelId: string | null;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<{ status?: string; name?: string; numberExists?: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  async function refreshAvatar() {
    if (!channelId) return toast.error("Vincule um canal a este atendimento.");
    setLoading(true);
    try {
      const r = await fetchProfilePicture({ data: { channelId, number: contact.wa_id } });
      if (!r.ok) throw new Error(r.error);
      if (r.profilePictureUrl) {
        await supabase.from("contacts").update({ avatar_url: r.profilePictureUrl }).eq("id", contact.id);
        qc.invalidateQueries({ queryKey: ["tickets"] });
        toast.success("Foto atualizada");
      } else toast.message("Sem foto pública disponível");
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  }

  async function loadProfile() {
    if (!channelId) return toast.error("Vincule um canal a este atendimento.");
    setLoading(true);
    try {
      const r = await fetchProfile({ data: { channelId, number: contact.wa_id } });
      if (!r.ok) throw new Error(r.error);
      const p = r.profile as any;
      setInfo({
        status: p?.status ?? p?.about ?? p?.description ?? undefined,
        name: p?.name ?? p?.wuid ?? undefined,
        numberExists: p?.numberExists,
      });
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  }

  const block = useMutation({
    mutationFn: async () => {
      if (!channelId) throw new Error("Vincule um canal a este atendimento.");
      const r = await blockContact({ data: { channelId, number: contact.wa_id } });
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => toast.success("Contato bloqueado"),
    onError: (e: Error) => toast.error(e.message),
  });
  const unblock = useMutation({
    mutationFn: async () => {
      if (!channelId) throw new Error("Vincule um canal a este atendimento.");
      const r = await unblockContact({ data: { channelId, number: contact.wa_id } });
      if (!r.ok) throw new Error(r.error);
    },
    onSuccess: () => toast.success("Contato desbloqueado"),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" title="Informações do contato">
          <Info className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex flex-col items-center gap-2 text-center">
          <ContactAvatar contact={contact} size={64} />
          <div className="font-medium">{contact.name || contact.phone || contact.wa_id}</div>
          <div className="text-xs text-muted-foreground">{contact.wa_id}</div>
        </div>
        <Separator className="my-3" />
        {info && (
          <div className="mb-3 space-y-1 rounded bg-muted/50 p-2 text-xs">
            {info.name && <div><span className="text-muted-foreground">Nome WA:</span> {info.name}</div>}
            {info.status && <div><span className="text-muted-foreground">Recado:</span> {info.status}</div>}
            {typeof info.numberExists === "boolean" && (
              <div className="flex items-center gap-1">
                {info.numberExists ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Ban className="h-3 w-3 text-destructive" />}
                {info.numberExists ? "Número ativo no WhatsApp" : "Número não está no WhatsApp"}
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" onClick={refreshAvatar} disabled={loading || !channelId}>
            {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />}
            Atualizar foto
          </Button>
          <Button variant="outline" size="sm" onClick={loadProfile} disabled={loading || !channelId}>
            {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Info className="mr-1 h-3 w-3" />}
            Ver perfil
          </Button>
          <Button variant="outline" size="sm" onClick={() => block.mutate()} disabled={block.isPending || !channelId}>
            <Ban className="mr-1 h-3 w-3" /> Bloquear
          </Button>
          <Button variant="outline" size="sm" onClick={() => unblock.mutate()} disabled={unblock.isPending || !channelId}>
            <ShieldOff className="mr-1 h-3 w-3" /> Desbloquear
          </Button>
        </div>
        {!channelId && (
          <p className="mt-3 text-[11px] text-muted-foreground">
            Este atendimento não está vinculado a um canal. Recursos do WhatsApp ficam desativados.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
