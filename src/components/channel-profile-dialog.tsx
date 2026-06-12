import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";
import {
  updateProfileName,
  updateProfilePicture,
  updateProfileStatus,
  updatePrivacySettings,
} from "@/lib/profile.functions";

export function ChannelProfileDialog({ channelId, channelName }: { channelId: string; channelName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Settings2 className="mr-1 h-4 w-4" /> Perfil
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Perfil do canal · {channelName}</DialogTitle></DialogHeader>
        <Tabs defaultValue="profile">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="profile">Perfil</TabsTrigger>
            <TabsTrigger value="privacy">Privacidade</TabsTrigger>
          </TabsList>
          <TabsContent value="profile" className="space-y-3 pt-3">
            <ProfileForm channelId={channelId} />
          </TabsContent>
          <TabsContent value="privacy" className="pt-3">
            <PrivacyForm channelId={channelId} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function ProfileForm({ channelId }: { channelId: string }) {
  const [name, setName] = useState("");
  const [picture, setPicture] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function run(label: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(label);
    try {
      const r = await fn();
      if (!r.ok) throw new Error(r.error);
      toast.success("Atualizado");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(null); }
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label className="text-xs">Nome do perfil</Label>
        <div className="flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Atendimento" />
          <Button disabled={!name || busy === "name"} onClick={() => run("name", () => updateProfileName({ data: { channelId, name } }))}>Salvar</Button>
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Foto de perfil (URL pública)</Label>
        <div className="flex gap-2">
          <Input value={picture} onChange={(e) => setPicture(e.target.value)} placeholder="https://..." />
          <Button disabled={!picture || busy === "pic"} onClick={() => run("pic", () => updateProfilePicture({ data: { channelId, picture } }))}>Salvar</Button>
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Recado / Status</Label>
        <div className="flex gap-2">
          <Input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Disponível" maxLength={139} />
          <Button disabled={!status || busy === "status"} onClick={() => run("status", () => updateProfileStatus({ data: { channelId, status } }))}>Salvar</Button>
        </div>
      </div>
    </div>
  );
}

const PRIVACY_FIELDS = [
  { key: "readReceipts", label: "Confirmações de leitura", options: ["all", "none"] },
  { key: "profile", label: "Foto do perfil", options: ["all", "contacts", "contact_blacklist", "none"] },
  { key: "status", label: "Recado", options: ["all", "contacts", "contact_blacklist", "none"] },
  { key: "online", label: "Online", options: ["all", "match_last_seen"] },
  { key: "lastSeen", label: "Visto por último", options: ["all", "contacts", "contact_blacklist", "none"] },
  { key: "groupAdd", label: "Quem pode me adicionar a grupos", options: ["all", "contacts", "contact_blacklist"] },
  { key: "callAdd", label: "Chamadas de desconhecidos", options: ["all", "known"] },
] as const;

function PrivacyForm({ channelId }: { channelId: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const payload: any = { channelId };
      for (const [k, v] of Object.entries(values)) if (v) payload[k] = v;
      const r = await updatePrivacySettings({ data: payload });
      if (!r.ok) throw new Error(r.error);
      toast.success("Privacidade atualizada");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      {PRIVACY_FIELDS.map((f) => (
        <div key={f.key} className="grid grid-cols-2 items-center gap-2">
          <Label className="text-xs">{f.label}</Label>
          <Select value={values[f.key] ?? ""} onValueChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}>
            <SelectTrigger><SelectValue placeholder="Manter atual" /></SelectTrigger>
            <SelectContent>
              {f.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ))}
      <Button className="w-full" onClick={save} disabled={busy}>Aplicar</Button>
    </div>
  );
}
