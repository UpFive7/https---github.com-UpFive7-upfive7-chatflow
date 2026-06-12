import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

async function loadChannel(supabase: any, channelId: string) {
  // RLS-checked read first to ensure the caller belongs to the channel's company
  const { data: ok, error: okErr } = await supabase
    .from("channels")
    .select("id, company_id")
    .eq("id", channelId)
    .single();
  if (okErr || !ok) throw new Error("Canal não encontrado ou sem acesso");

  const { data: ch, error } = await supabaseAdmin
    .from("channels")
    .select("id, evolution_instance, evolution_token")
    .eq("id", channelId)
    .single();
  if (error || !ch) throw new Error("Canal não encontrado");
  if (!ch.evolution_instance || !ch.evolution_token) {
    throw new Error("Canal sem credenciais Evolution configuradas");
  }
  return ch as { id: string; evolution_instance: string; evolution_token: string };
}

async function evoCall(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  token: string,
  body?: unknown,
) {
  const base = process.env.EVOLUTION_URL?.replace(/\/$/, "");
  if (!base) throw new Error("EVOLUTION_URL ausente");
  const r = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json", apikey: token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await r.text();
  let json: any = null;
  try { json = raw ? JSON.parse(raw) : null; } catch {}
  if (!r.ok) {
    const msg = json?.error?.message ?? json?.message ?? raw.slice(0, 200) ?? `HTTP ${r.status}`;
    throw new Error(`Evolution ${path} ${r.status}: ${msg}`);
  }
  return json;
}

const channelIdSchema = z.string().uuid();
const numberSchema = z.string().min(5).max(32);

// ─────────────────────────────────────────────────────────────────────────────
// Avatar / profile fetch
// ─────────────────────────────────────────────────────────────────────────────
export const fetchProfilePicture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, number: numberSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const ch = await loadChannel(context.supabase, data.channelId);
      const res = await evoCall("POST", `/chat/fetchProfilePictureUrl/${ch.evolution_instance}`, ch.evolution_token, {
        number: data.number,
      });
      return { ok: true as const, profilePictureUrl: res?.profilePictureUrl ?? res?.url ?? null, raw: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

export const fetchProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, number: numberSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const ch = await loadChannel(context.supabase, data.channelId);
      const res = await evoCall("POST", `/chat/fetchProfile/${ch.evolution_instance}`, ch.evolution_token, {
        number: data.number,
      });
      return { ok: true as const, profile: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// Check / find WhatsApp numbers
// ─────────────────────────────────────────────────────────────────────────────
export const checkWhatsappNumbers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      channelId: channelIdSchema,
      numbers: z.array(numberSchema).min(1).max(50),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const ch = await loadChannel(context.supabase, data.channelId);
      const res = await evoCall("POST", `/chat/whatsappNumbers/${ch.evolution_instance}`, ch.evolution_token, {
        numbers: data.numbers,
      });
      return { ok: true as const, results: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// Block / Unblock
// ─────────────────────────────────────────────────────────────────────────────
async function setBlock(
  ctx: { supabase: any },
  channelId: string,
  number: string,
  status: "block" | "unblock",
) {
  const ch = await loadChannel(ctx.supabase, channelId);
  return evoCall(
    "POST",
    `/chat/updateBlockStatus/${ch.evolution_instance}`,
    ch.evolution_token,
    { number, status },
  );
}

export const blockContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, number: numberSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const res = await setBlock(context, data.channelId, data.number, "block");
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

export const unblockContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, number: numberSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const res = await setBlock(context, data.channelId, data.number, "unblock");
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// Privacy settings  (admin only – mutates the channel's own profile)
// ─────────────────────────────────────────────────────────────────────────────
async function requireCompanyAdmin(userId: string, companyId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("company_id", companyId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Apenas administradores podem alterar este recurso");
}

const privacyValue = z.enum(["all", "contacts", "contact_blacklist", "none", "match_last_seen", ""]);

export const updatePrivacySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      channelId: channelIdSchema,
      readReceipts: z.enum(["all", "none", ""]).optional(),
      profile: privacyValue.optional(),
      status: privacyValue.optional(),
      online: z.enum(["all", "match_last_seen", ""]).optional(),
      lastSeen: privacyValue.optional(),
      groupAdd: privacyValue.optional(),
      callAdd: privacyValue.optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { data: ch, error } = await context.supabase
        .from("channels").select("company_id").eq("id", data.channelId).single();
      if (error || !ch) throw new Error("Canal não encontrado");
      await requireCompanyAdmin(context.userId, ch.company_id);

      const channel = await loadChannel(context.supabase, data.channelId);
      const { channelId: _, ...body } = data;
      const res = await evoCall(
        "POST",
        `/chat/updatePrivacySettings/${channel.evolution_instance}`,
        channel.evolution_token,
        body,
      );
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// Profile name / picture / status (admin only)
// ─────────────────────────────────────────────────────────────────────────────
async function adminEvoCall(
  ctx: { supabase: any; userId: string },
  channelId: string,
  path: (instance: string) => string,
  body: unknown,
) {
  const { data: ch, error } = await ctx.supabase
    .from("channels").select("company_id").eq("id", channelId).single();
  if (error || !ch) throw new Error("Canal não encontrado");
  await requireCompanyAdmin(ctx.userId, ch.company_id);
  const channel = await loadChannel(ctx.supabase, channelId);
  return evoCall("POST", path(channel.evolution_instance), channel.evolution_token, body);
}

export const updateProfileName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, name: z.string().min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const res = await adminEvoCall(context, data.channelId,
        (i) => `/chat/updateProfileName/${i}`, { name: data.name });
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

export const updateProfilePicture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, picture: z.string().url().max(2048) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const res = await adminEvoCall(context, data.channelId,
        (i) => `/chat/updateProfilePicture/${i}`, { picture: data.picture });
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

export const updateProfileStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ channelId: channelIdSchema, status: z.string().min(1).max(139) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const res = await adminEvoCall(context, data.channelId,
        (i) => `/chat/updateProfileStatus/${i}`, { status: data.status });
      return { ok: true as const, result: res };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
