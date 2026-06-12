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
  // PIX-only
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
  // CTA group: copy/url/call may be combined; nothing else to enforce server-side.
}

export const sendWhatsappButtons = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      ticketId: z.string().uuid(),
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(1024),
      footer: z.string().min(1).max(120),
      buttons: z.array(buttonSchema).min(1).max(3),
      delay: z.number().int().min(0).max(60000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      validateButtonCombo(data.buttons);
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const summary = `${data.title}\n${data.description}`;
      const messageId = await persistOutbound({
        ticket, userId: context.userId, body: summary, mediaType: "buttons",
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/button", evolutionToken, {
            number: waId,
            title: data.title,
            description: data.description,
            footer: data.footer,
            buttons: data.buttons,
            delay: data.delay,
          });
        } catch (e) {
          console.error("[whatsapp] send/button", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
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
      const messageId = await persistOutbound({
        ticket, userId: context.userId, body: data.body, mediaType: "carousel",
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/carousel", evolutionToken, {
            number: waId,
            body: data.body,
            footer: data.footer,
            cards: data.cards,
            delay: data.delay,
          });
        } catch (e) {
          console.error("[whatsapp] send/carousel", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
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
      footerText: z.string().min(1).max(120),
      buttonText: z.string().min(1).max(20),
      sections: z.array(listSectionSchema).min(1).max(10),
      delay: z.number().int().min(0).max(60000).optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    try {
      const { ticket, evolutionToken, waId } = await loadTicketAndChannel(context.supabase, data.ticketId);
      const summary = `${data.title}\n${data.description}`;
      const messageId = await persistOutbound({
        ticket, userId: context.userId, body: summary, mediaType: "list",
      });
      if (evolutionToken && waId) {
        try {
          await evoSend("/send/list", evolutionToken, {
            number: waId,
            title: data.title,
            description: data.description,
            footerText: data.footerText,
            buttonText: data.buttonText,
            sections: data.sections,
            delay: data.delay,
          });
        } catch (e) {
          console.error("[whatsapp] send/list", e);
          return { ok: true as const, messageId, warning: (e as Error).message };
        }
      }
      return { ok: true as const, messageId };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  });

