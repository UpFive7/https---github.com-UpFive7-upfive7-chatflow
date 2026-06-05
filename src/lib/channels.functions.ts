import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function evoEnv() {
  const url = process.env.EVOLUTION_URL?.replace(/\/$/, "");
  const key = process.env.EVOLUTION_API_KEY;
  if (!url || !key) throw new Error("Evolution não configurada (EVOLUTION_URL / EVOLUTION_API_KEY)");
  return { url, key };
}

async function evo(path: string, init?: RequestInit) {
  const { url, key } = evoEnv();
  const r = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      ...(init?.headers ?? {}),
    },
  });
  const body = await r.text();
  let json: any = null;
  try { json = body ? JSON.parse(body) : null; } catch {}
  return { ok: r.ok, status: r.status, json, body };
}

async function getCompanyId(supabase: any): Promise<string> {
  const { data } = await supabase.from("profiles").select("company_id").maybeSingle();
  if (!data?.company_id) throw new Error("Perfil sem empresa");
  return data.company_id;
}

async function loadChannel(channelId: string, companyId: string) {
  const { data, error } = await supabaseAdmin
    .from("channels")
    .select("id, company_id, evolution_instance")
    .eq("id", channelId)
    .single();
  if (error || !data) throw new Error("Canal não encontrado");
  if (data.company_id !== companyId) throw new Error("Acesso negado");
  if (!data.evolution_instance) throw new Error("Canal sem instância Evolution");
  return data;
}

function mapState(s?: string): "disconnected" | "connecting" | "connected" {
  if (s === "open") return "connected";
  if (s === "connecting") return "connecting";
  return "disconnected";
}

function siteUrl() {
  return process.env.SITE_URL || "https://crmup.lovable.app";
}

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "canal";

export const createChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    name: z.string().min(1).max(80),
    instance: z.string().min(1).max(60).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const instance = data.instance ?? `${slugify(data.name)}-${Math.random().toString(36).slice(2, 6)}`;

    const webhookUrl = `${siteUrl()}/api/public/whatsapp/inbound`;
    const create = await evo("/instance/create", {
      method: "POST",
      body: JSON.stringify({
        instanceName: instance,
        integration: "WHATSAPP-BAILEYS",
        qrcode: true,
        webhook: {
          url: webhookUrl,
          byEvents: false,
          base64: true,
          events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
        },
      }),
    });
    if (!create.ok) {
      return { ok: false as const, error: `Evolution ${create.status}: ${create.body.slice(0, 200)}` };
    }

    const { data: inserted, error } = await supabaseAdmin
      .from("channels")
      .insert({
        company_id: companyId,
        name: data.name,
        evolution_instance: instance,
        status: "disconnected",
      })
      .select("id")
      .single();
    if (error) {
      // rollback Evolution side
      await evo(`/instance/delete/${instance}`, { method: "DELETE" });
      return { ok: false as const, error: error.message };
    }
    return { ok: true as const, channelId: inserted.id, instance };
  });

const idSchema = z.object({ channelId: z.string().uuid() });

export const getChannelStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    const r = await evo(`/instance/connectionState/${ch.evolution_instance}`);
    if (!r.ok) return { ok: false as const, error: `Evolution ${r.status}` };
    const state = r.json?.instance?.state ?? r.json?.state;
    const dbStatus = mapState(state);
    await supabaseAdmin
      .from("channels")
      .update({ status: dbStatus, last_seen_at: new Date().toISOString() })
      .eq("id", ch.id);
    return { ok: true as const, status: dbStatus, rawState: state ?? null };
  });

export const getChannelQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    const r = await evo(`/instance/connect/${ch.evolution_instance}`);
    if (!r.ok) return { ok: false as const, error: `Evolution ${r.status}` };
    let qr: string | null = r.json?.base64 ?? null;
    if (qr && !qr.startsWith("data:")) qr = `data:image/png;base64,${qr}`;
    return { ok: true as const, qr, pairingCode: r.json?.pairingCode ?? null };
  });

export const logoutChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    const r = await evo(`/instance/logout/${ch.evolution_instance}`, { method: "DELETE" });
    await supabaseAdmin
      .from("channels")
      .update({ status: "disconnected", phone_number: null })
      .eq("id", ch.id);
    return { ok: r.ok };
  });

export const deleteChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const { data: ch } = await supabaseAdmin
      .from("channels")
      .select("id, company_id, evolution_instance")
      .eq("id", data.channelId)
      .single();
    if (!ch || ch.company_id !== companyId) return { ok: false as const, error: "Acesso negado" };
    if (ch.evolution_instance) {
      await evo(`/instance/logout/${ch.evolution_instance}`, { method: "DELETE" });
      await evo(`/instance/delete/${ch.evolution_instance}`, { method: "DELETE" });
    }
    const { error } = await supabaseAdmin.from("channels").delete().eq("id", ch.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
