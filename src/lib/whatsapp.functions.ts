import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

async function loadTicketAndChannel(supabase: any, ticketId: string) {
  const { data: ticket, error } = await supabase
    .from("tickets")
    .select("id, company_id, contact_id, channel_id, contacts(wa_id)")
    .eq("id", ticketId)
    .single();
  if (error || !ticket) throw new Error("Ticket não encontrado");

  let evolutionToken: string | null = null;
  if (ticket.channel_id) {
    const { data: ch } = await supabaseAdmin
      .from("channels")
      .select("evolution_token")
      .eq("id", ticket.channel_id)
      .single();
    evolutionToken = ch?.evolution_token ?? null;
  }
  const waId = (ticket as { contacts: { wa_id: string } | null }).contacts?.wa_id ?? null;
  return { ticket, evolutionToken, waId };
}

async function evoSend(path: string, token: string, body: unknown) {
  const url = process.env.EVOLUTION_URL?.replace(/\/$/, "");
  if (!url) throw new Error("EVOLUTION_URL ausente");
  const r = await fetch(`${url}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: token },
    body: JSON.stringify(body),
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

async function persistOutbound(args: {
  ticket: { id: string; company_id: string };
  userId: string;
  body?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
}) {
  const { data: inserted, error } = await supabaseAdmin
    .from("messages")
    .insert({
      company_id: args.ticket.company_id,
      ticket_id: args.ticket.id,
      direction: "outbound",
      body: args.body ?? null,
      media_url: args.mediaUrl ?? null,
      media_type: args.mediaType ?? null,
      sent_by_user_id: args.userId,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await supabaseAdmin
    .from("tickets")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", args.ticket.id);
  return inserted.id as string;
}

// ─────────────────────────────────────────────────────────────────────────────
// /send/text
// ─────────────────────────────────────────────────────────────────────────────
export const sendWhatsappMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ ticketId: z.string().uuid(), body: z.string().min(1).max(4000) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const messageId = await persistOutbound({ ticket, userId: context.userId, body: data.body });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/text", evolutionToken, { number: waId, text: data.body });
        } catch (e) {
          console.error("[whatsapp] send/text", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/media  (image | video | document | audio)
// ─────────────────────────────────────────────────────────────────────────────
const mediaTypeSchema = z.enum(["image", "video", "document", "audio"]);

export const sendWhatsappMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      url: z.string().url().max(2048),
      type: mediaTypeSchema,
      caption: z.string().max(2000).optional(),
      filename: z.string().max(255).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const messageId = await persistOutbound({
        ticket,
        userId: context.userId,
        body: data.caption ?? null,
        mediaUrl: data.url,
        mediaType: data.type,
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/media", evolutionToken, {
            number: waId,
            type: data.type,
            url: data.url,
            caption: data.caption,
            filename: data.filename,
          });
        } catch (e) {
          console.error("[whatsapp] send/media", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/sticker
// ─────────────────────────────────────────────────────────────────────────────
export const sendWhatsappSticker = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ ticketId: z.string().uuid(), url: z.string().url().max(2048) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const messageId = await persistOutbound({
        ticket,
        userId: context.userId,
        mediaUrl: data.url,
        mediaType: "sticker",
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/sticker", evolutionToken, { number: waId, sticker: data.url });
        } catch (e) {
          console.error("[whatsapp] send/sticker", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/link
// ─────────────────────────────────────────────────────────────────────────────
export const sendWhatsappLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      url: z.string().url().max(2048),
      text: z.string().max(2000).optional(),
      title: z.string().max(255).optional(),
      description: z.string().max(500).optional(),
      imgUrl: z.string().url().max(2048).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const messageId = await persistOutbound({
        ticket,
        userId: context.userId,
        body: data.text ?? data.url,
        mediaUrl: data.url,
        mediaType: "link",
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/link", evolutionToken, {
            number: waId,
            url: data.url,
            text: data.text,
            title: data.title,
            description: data.description,
            imgUrl: data.imgUrl,
          });
        } catch (e) {
          console.error("[whatsapp] send/link", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });
