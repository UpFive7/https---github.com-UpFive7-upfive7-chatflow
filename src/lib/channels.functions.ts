import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function loadChannel(channelId: string, companyId: string) {
  const { data, error } = await supabaseAdmin
    .from("channels")
    .select("id, company_id, worker_url, worker_token")
    .eq("id", channelId)
    .single();
  if (error || !data) throw new Error("Canal não encontrado");
  if (data.company_id !== companyId) throw new Error("Acesso negado");
  if (!data.worker_url || !data.worker_token) throw new Error("Canal sem worker configurado");
  return data;
}

async function getCompanyId(supabase: any): Promise<string> {
  const { data } = await supabase.from("profiles").select("company_id").maybeSingle();
  if (!data?.company_id) throw new Error("Perfil sem empresa");
  return data.company_id;
}

async function callWorker(url: string, token: string, path: string, init?: RequestInit) {
  const r = await fetch(`${url.replace(/\/$/, "")}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      "X-Worker-Token": token,
      "Content-Type": "application/json",
    },
  });
  const body = await r.text();
  let json: any = null;
  try { json = body ? JSON.parse(body) : null; } catch {}
  return { ok: r.ok, status: r.status, json, body };
}

const idSchema = z.object({ channelId: z.string().uuid() });

export const getChannelStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    try {
      const r = await callWorker(ch.worker_url!, ch.worker_token!, "/status");
      if (!r.ok) return { ok: false as const, error: `worker ${r.status}` };
      const rawStatus = r.json?.status ?? "disconnected";
      // worker returns: disconnected | qr | connected; enum is disconnected | connecting | connected
      const dbStatus = rawStatus === "qr" ? "connecting" : rawStatus;
      const phoneNumber = r.json?.phoneNumber ?? null;
      await supabaseAdmin
        .from("channels")
        .update({ status: dbStatus, phone_number: phoneNumber, last_seen_at: new Date().toISOString() })
        .eq("id", ch.id);
      return { ok: true as const, status: rawStatus, phoneNumber };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

export const getChannelQr = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    const r = await callWorker(ch.worker_url!, ch.worker_token!, "/qr");
    if (!r.ok) return { ok: false as const, error: `worker ${r.status}` };
    return { ok: true as const, status: r.json?.status ?? "disconnected", qr: r.json?.qr ?? null };
  });

export const logoutChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data, context }) => {
    const companyId = await getCompanyId(context.supabase);
    const ch = await loadChannel(data.channelId, companyId);
    const r = await callWorker(ch.worker_url!, ch.worker_token!, "/logout", { method: "POST" });
    await supabaseAdmin
      .from("channels")
      .update({ status: "disconnected", phone_number: null })
      .eq("id", ch.id);
    return { ok: r.ok };
  });
