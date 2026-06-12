import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { randomBytes } from "crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";


// ─────────────────────────────────────────────────────────────────────────────
// Evolution GO client (https://github.com/EvolutionAPI/evolution-go)
//
// Auth model:
//   - Global apikey (EVOLUTION_API_KEY)  → create / delete / list instances
//   - Per-instance token (channels.evolution_token)
//     → connect / qr / status / logout / send/* (sent as `apikey` header)
// ─────────────────────────────────────────────────────────────────────────────

function evoEnv() {
  const url = process.env.EVOLUTION_URL?.replace(/\/$/, "");
  const key = process.env.EVOLUTION_API_KEY;
  if (!url || !key) throw new Error("Evolution não configurada (EVOLUTION_URL / EVOLUTION_API_KEY)");
  return { url, key };
}

async function evo(path: string, apikey: string, init?: RequestInit) {
  const { url } = evoEnv();
  const r = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      apikey,
      ...(init?.headers ?? {}),
    },
  });
  const body = await r.text();
  let json: any = null;
  try { json = body ? JSON.parse(body) : null; } catch {}
  return { ok: r.ok, status: r.status, json, body };
}

const evoGlobal = (path: string, init?: RequestInit) => evo(path, evoEnv().key, init);
const evoInstance = (path: string, token: string, init?: RequestInit) => evo(path, token, init);

function evoError(r: Awaited<ReturnType<typeof evo>>) {
  return r.json?.error?.message ?? r.json?.error ?? r.json?.message ?? (r.body.slice(0, 240) || "erro desconhecido");
}

function evoData(json: any) {
  return json?.data ?? json?.instance ?? json;
}

async function findEvolutionInstance(name: string) {
  const r = await evoGlobal("/instance/all");
  if (!r.ok) return null;
  const items = Array.isArray(r.json?.data) ? r.json.data : Array.isArray(r.json?.instances) ? r.json.instances : [];
  return items.find((item: any) => item?.name === name) ?? null;
}

async function getCompanyId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("profiles")
    .select("company_id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`Perfil: ${error.message}`);
  if (data?.company_id) return data.company_id;

  // Fallback via admin (in case RLS hides the row): create profile+company if missing.
  const { data: admin } = await supabaseAdmin
    .from("profiles")
    .select("company_id")
    .eq("id", userId)
    .maybeSingle();
  if (admin?.company_id) return admin.company_id;

  const { data: company, error: cErr } = await supabaseAdmin
    .from("companies")
    .insert({ name: "Minha Empresa" })
    .select("id")
    .single();
  if (cErr || !company) throw new Error("Não foi possível criar empresa");
  await supabaseAdmin.from("profiles").upsert({ id: userId, company_id: company.id });
  await supabaseAdmin.from("user_roles").insert({ user_id: userId, company_id: company.id, role: "admin" }).select();
  return company.id;
}

async function requireCompanyAdmin(userId: string, companyId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("company_id", companyId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("Acesso negado: requer administrador");
}

async function loadChannel(channelId: string, companyId: string) {
  const { data, error } = await supabaseAdmin
    .from("channels")
    .select("id, company_id, evolution_instance, evolution_instance_id, evolution_token")
    .eq("id", channelId)
    .single();
  if (error || !data) throw new Error("Canal não encontrado");
  if (data.company_id !== companyId) throw new Error("Acesso negado");
  if (!data.evolution_token) throw new Error("Canal sem token Evolution");
  return data;
}


function siteUrl() {
  return process.env.SITE_URL || "https://crmup.lovable.app";
}

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "canal";

function randSuffix() { return randomBytes(4).toString("hex"); }
function randToken() { return randomBytes(32).toString("hex"); }


function mapState(s?: { Connected?: boolean; LoggedIn?: boolean } | any): "disconnected" | "connecting" | "connected" {
  if (!s) return "disconnected";
  if (s.Connected && s.LoggedIn) return "connected";
  if (s.Connected || s.LoggedIn) return "connecting";
  return "disconnected";
}

// ─────────────────────────────────────────────────────────────────────────────
// createChannel
// ─────────────────────────────────────────────────────────────────────────────
export const createChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    name: z.string().min(1).max(80),
    instance: z.string().min(1).max(60).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase, context.userId);
    await requireCompanyAdmin(context.userId, companyId);
    const instanceName = data.instance ?? `${slugify(data.name)}-${randSuffix()}`;
    let token = randToken();

    let instanceId: string | undefined;
    let createdNow = false;

    const { data: existingChannel } = await supabaseAdmin
      .from("channels")
      .select("id")
      .eq("company_id", companyId)
      .eq("evolution_instance", instanceName)
      .maybeSingle();
    if (existingChannel) {
      return { ok: false as const, error: "Já existe um canal com esse nome de instância." };
    }

    console.log("[evolution] createChannel:start", { instanceName });

    const create = await evoGlobal("/instance/create", {
      method: "POST",
      body: JSON.stringify({ name: instanceName, token }),
    });
    if (!create.ok) {
      const alreadyExists = /already exists|já existe|exist/i.test(create.body);
      const existing = alreadyExists ? await findEvolutionInstance(instanceName) : null;
      if (!existing?.token) {
        console.error("[evolution] createChannel:create failed", { instanceName, status: create.status, error: evoError(create) });
        return { ok: false as const, error: `Evolution ${create.status}: ${evoError(create)}` };
      }
      token = existing.token;
      instanceId = existing.id;
      console.log("[evolution] createChannel:reusing instance", { instanceName, hasId: !!instanceId });
    } else {
      const created = evoData(create.json);
      instanceId = created?.id;
      token = created?.token ?? token;
      createdNow = true;
    }

    // register webhook + events
    const webhookUrl = `${siteUrl()}/api/public/whatsapp/inbound?token=${encodeURIComponent(token)}`;
    const connect = await evoInstance("/instance/connect", token, {
      method: "POST",
      body: JSON.stringify({
        webhookUrl,
        subscribe: ["MESSAGE", "CONNECTION", "QRCODE"],
        immediate: true,
      }),
    });
    if (!connect.ok) {
      console.error("[evolution] createChannel:connect failed", { instanceName, status: connect.status, error: evoError(connect) });
      if (createdNow && instanceId) await evoGlobal(`/instance/delete/${instanceId}`, { method: "DELETE" }).catch(() => {});
      return { ok: false as const, error: `Evolution connect ${connect.status}: ${evoError(connect)}` };
    }

    const { data: inserted, error } = await supabaseAdmin
      .from("channels")
      .insert({
        company_id: companyId,
        name: data.name,
        evolution_instance: instanceName,
        evolution_instance_id: instanceId ?? null,
        evolution_token: token,
        status: "connecting",
      })
      .select("id")
      .single();
    if (error) {
      if (createdNow && instanceId) await evoGlobal(`/instance/delete/${instanceId}`, { method: "DELETE" });
      return { ok: false as const, error: error.message };
    }
    console.log("[evolution] createChannel:ready", { instanceName, channelId: inserted.id });
    return { ok: true as const, channelId: inserted.id, instance: instanceName };
  });

// ─────────────────────────────────────────────────────────────────────────────
const idSchema = z.object({ channelId: z.string().uuid() });

export const getChannelStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase, context.userId);
    await requireCompanyAdmin(context.userId, companyId);
    const ch = await loadChannel(data.channelId, companyId);

    const r = await evoInstance("/instance/status", ch.evolution_token!);
    if (!r.ok) return { ok: false as const, error: `Evolution ${r.status}: ${evoError(r)}` };
    const raw = evoData(r.json) ?? {};
    const dbStatus = mapState(raw);
    await supabaseAdmin
      .from("channels")
      .update({
        status: dbStatus,
        last_seen_at: new Date().toISOString(),
        phone_number: raw?.Name ?? undefined,
      })
      .eq("id", ch.id);
    return { ok: true as const, status: dbStatus, name: raw?.Name ?? null };
  });

export const getChannelQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase, context.userId);
    await requireCompanyAdmin(context.userId, companyId);
    const ch = await loadChannel(data.channelId, companyId);


    // ensure webhook + subscription are set (idempotent)
    const webhookUrl = `${siteUrl()}/api/public/whatsapp/inbound?token=${encodeURIComponent(ch.evolution_token!)}`;
    const connect = await evoInstance("/instance/connect", ch.evolution_token!, {
      method: "POST",
      body: JSON.stringify({
        webhookUrl,
        subscribe: ["MESSAGE", "CONNECTION", "QRCODE"],
        immediate: true,
      }),
    });
    if (!connect.ok) return { ok: false as const, error: `Evolution connect ${connect.status}: ${evoError(connect)}` };

    const r = await evoInstance("/instance/qr", ch.evolution_token!);
    if (!r.ok) return { ok: false as const, error: `Evolution ${r.status}: ${evoError(r)}` };
    const raw = evoData(r.json) ?? {};
    let qr: string | null = raw.Qrcode ?? raw.qrcode ?? raw.qrCode ?? raw.qr ?? null;
    if (qr && !qr.startsWith("data:")) qr = `data:image/png;base64,${qr}`;
    return { ok: true as const, qr };
  });

export const logoutChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase, context.userId);
    await requireCompanyAdmin(context.userId, companyId);
    const ch = await loadChannel(data.channelId, companyId);

    const r = await evoInstance("/instance/logout", ch.evolution_token!, { method: "DELETE" });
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
    const companyId = await getCompanyId(context.supabase, context.userId);
    await requireCompanyAdmin(context.userId, companyId);

    const { data: ch } = await supabaseAdmin
      .from("channels")
      .select("id, company_id, evolution_instance_id, evolution_token")
      .eq("id", data.channelId)
      .single();
    if (!ch || ch.company_id !== companyId) return { ok: false as const, error: "Acesso negado" };
    if (ch.evolution_token) {
      await evoInstance("/instance/logout", ch.evolution_token, { method: "DELETE" }).catch(() => {});
    }
    if (ch.evolution_instance_id) {
      await evoGlobal(`/instance/delete/${ch.evolution_instance_id}`, { method: "DELETE" }).catch(() => {});
    }
    const { error } = await supabaseAdmin.from("channels").delete().eq("id", ch.id);
    if (error) return { ok: false as const, error: error.message };
    return { ok: true as const };
  });
