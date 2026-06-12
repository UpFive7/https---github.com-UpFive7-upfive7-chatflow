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
    .select("id, company_id, contact_id, channel_id, contacts(wa_id, phone)")
    .eq("id", ticketId)
    .single();
  if (error || !ticket) throw new Error("Ticket não encontrado");

  let channelId: string | null = ticket.channel_id ?? null;

  // Auto-attach: if ticket has no channel, pick the company's connected channel
  if (!channelId) {
    const { data: chs } = await supabaseAdmin
      .from("channels")
      .select("id")
      .eq("company_id", ticket.company_id)
      .eq("status", "connected")
      .limit(2);
    if (chs && chs.length === 1) {
      channelId = chs[0].id;
      await supabaseAdmin.from("tickets").update({ channel_id: channelId }).eq("id", ticketId);
    } else if (!chs || chs.length === 0) {
      throw new Error("Nenhum canal WhatsApp conectado. Conecte um canal antes de enviar.");
    } else {
      throw new Error("Este ticket não tem canal vinculado. Vincule um canal antes de enviar.");
    }
  }

  const { data: ch } = await supabaseAdmin
    .from("channels")
    .select("evolution_token")
    .eq("id", channelId)
    .single();
  const evolutionToken = ch?.evolution_token ?? null;
  if (!evolutionToken) throw new Error("Canal sem token Evolution configurado.");

  const contact = (ticket as { contacts: { wa_id: string | null; phone: string | null } | null }).contacts;
  const waId = contact?.wa_id ?? contact?.phone ?? null;
  if (!waId) throw new Error("Contato sem número de WhatsApp.");

  return { ticket: { ...ticket, channel_id: channelId }, evolutionToken, waId };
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
  waMessageId?: string | null;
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
      wa_message_id: args.waMessageId ?? null,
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

function extractWaId(json: any): string | null {
  return json?.data?.Info?.ID ?? json?.data?.key?.id ?? json?.key?.id ?? null;
}

/**
 * Send-first / persist-on-success. If there is no channel or contact wa_id,
 * we still persist (channel-less ticket) so internal notes work. Otherwise,
 * an Evolution failure surfaces as { ok:false } and the message is NOT stored,
 * so the user sees the real error instead of a phantom "sent" message.
 */
async function sendThenPersist(opts: {
  ticket: { id: string; company_id: string };
  userId: string;
  evolutionToken: string | null;
  waId: string | null;
  evoPath: string;
  evoBody: unknown;
  persist: { body?: string | null; mediaUrl?: string | null; mediaType?: string | null };
}) {
  let waMessageId: string | null = null;
  if (opts.evolutionToken && opts.waId) {
    const json = await evoSend(opts.evoPath, opts.evolutionToken, opts.evoBody);
    waMessageId = extractWaId(json);
  }
  const messageId = await persistOutbound({
    ticket: opts.ticket,
    userId: opts.userId,
    waMessageId,
    ...opts.persist,
  });
  return { ok: true as const, messageId, waMessageId };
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
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/text",
        evoBody: { number: waId, text: data.body },
        persist: { body: data.body },
      });
    } catch (e) {
      console.error("[whatsapp] send/text", e);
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
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/media",
        evoBody: { number: waId, type: data.type, url: data.url, caption: data.caption, filename: data.filename },
        persist: { body: data.caption ?? null, mediaUrl: data.url, mediaType: data.type },
      });
    } catch (e) {
      console.error("[whatsapp] send/media", e);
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
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/sticker",
        evoBody: { number: waId, sticker: data.url },
        persist: { mediaUrl: data.url, mediaType: "sticker" },
      });
    } catch (e) {
      console.error("[whatsapp] send/sticker", e);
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
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/link",
        evoBody: { number: waId, url: data.url, text: data.text, title: data.title, description: data.description, imgUrl: data.imgUrl },
        persist: { body: data.text ?? data.url, mediaUrl: data.url, mediaType: "link" },
      });
    } catch (e) {
      console.error("[whatsapp] send/link", e);
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/button — Interactive buttons (reply / copy / url / call / pix)
// ─────────────────────────────────────────────────────────────────────────────
const buttonSchema = z.object({
  type: z.enum(["reply", "copy", "url", "call", "pix"]),
  displayText: z.string().min(1).max(80),
  id: z.string().max(256).optional(),
  url: z.string().url().max(2048).optional(),
  phoneNumber: z.string().max(32).optional(),
  copyCode: z.string().max(256).optional(),
  currency: z.string().max(8).optional(),
  key: z.string().max(256).optional(),
  keyType: z.enum(["cpf", "cnpj", "email", "phone", "random"]).optional(),
  name: z.string().max(120).optional(),
});

function validateButtonCombo(buttons: z.infer<typeof buttonSchema>[]) {
  const types = new Set(buttons.map((b) => b.type));
  if (types.has("pix") && buttons.length > 1) {
    throw new Error("Botão PIX deve ser enviado sozinho.");
  }
  if (types.has("reply")) {
    if (buttons.filter((b) => b.type === "reply").length > 3) {
      throw new Error("Máximo de 3 botões 'reply' por mensagem.");
    }
    if (types.size > 1) {
      throw new Error("Botões 'reply' não podem ser misturados com outros tipos.");
    }
  }
}

export const sendWhatsappButtons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(1024),
      footer: z.string().max(120).optional().default(""),
      buttons: z.array(buttonSchema).min(1).max(3),
      delay: z.number().int().min(0).max(60000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      validateButtonCombo(data.buttons);
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const summary = `${data.title}\n${data.description}`;
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/button",
        evoBody: {
          number: waId,
          title: data.title,
          description: data.description,
          footer: data.footer || undefined,
          buttons: data.buttons,
          delay: data.delay,
        },
        persist: { body: summary, mediaType: "buttons" },
      });
    } catch (e) {
      console.error("[whatsapp] send/button", e);
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/carousel — Interactive carousel
// ─────────────────────────────────────────────────────────────────────────────
const carouselButtonSchema = z.object({
  type: z.enum(["REPLY", "URL", "CALL", "COPY"]).default("REPLY"),
  displayText: z.string().min(1).max(80),
  id: z.string().max(2048).optional(),
  copyCode: z.string().max(256).optional(),
});

const cardSchema = z.object({
  header: z.object({
    title: z.string().max(120).optional(),
    subtitle: z.string().max(120).optional(),
    imageUrl: z.string().url().max(2048).optional(),
    videoUrl: z.string().url().max(2048).optional(),
  }),
  body: z.object({ text: z.string().min(1).max(1024) }),
  footer: z.string().max(120).optional(),
  buttons: z.array(carouselButtonSchema).max(3).optional(),
});

export const sendWhatsappCarousel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      body: z.string().min(1).max(1024),
      footer: z.string().max(120).optional(),
      cards: z.array(cardSchema).min(1).max(10),
      delay: z.number().int().min(0).max(60000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/carousel",
        evoBody: { number: waId, body: data.body, footer: data.footer, cards: data.cards, delay: data.delay },
        persist: { body: data.body, mediaType: "carousel" },
      });
    } catch (e) {
      console.error("[whatsapp] send/carousel", e);
      return { ok: false as const, error: (e as Error).message };
    }
  });

// ─────────────────────────────────────────────────────────────────────────────
// /send/list — Interactive list (single-select menu)
// ─────────────────────────────────────────────────────────────────────────────
const listRowSchema = z.object({
  title: z.string().min(1).max(72),
  description: z.string().max(72).optional(),
  rowId: z.string().max(200).optional(),
});
const listSectionSchema = z.object({
  title: z.string().max(72).optional(),
  rows: z.array(listRowSchema).min(1).max(10),
});

export const sendWhatsappList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(1024),
      footerText: z.string().max(120).optional().default(""),
      buttonText: z.string().min(1).max(20),
      sections: z.array(listSectionSchema).min(1).max(10),
      delay: z.number().int().min(0).max(60000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const summary = `${data.title}\n${data.description}`;
      return await sendThenPersist({
        ticket, userId: context.userId, evolutionToken, waId,
        evoPath: "/send/list",
        evoBody: {
          number: waId,
          title: data.title,
          description: data.description,
          footerText: data.footerText || undefined,
          buttonText: data.buttonText,
          sections: data.sections,
          delay: data.delay,
        },
        persist: { body: summary, mediaType: "list" },
      });
    } catch (e) {
      console.error("[whatsapp] send/list", e);
      return { ok: false as const, error: (e as Error).message };
    }
  });


