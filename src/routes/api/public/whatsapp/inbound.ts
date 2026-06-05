import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Evolution API v2 webhook payload:
// { event: "messages.upsert", instance: "<instanceName>",
//   data: { key:{remoteJid, fromMe, id}, pushName, message:{conversation|...}, messageTimestamp } }
// Auth: header `apikey` = EVOLUTION_API_KEY (global)

function extractText(message: any): string | null {
  if (!message) return null;
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.documentMessage?.caption ||
    (message.audioMessage ? "[áudio]" : null) ||
    (message.imageMessage ? "[imagem]" : null) ||
    (message.videoMessage ? "[vídeo]" : null) ||
    (message.documentMessage ? "[documento]" : null) ||
    (message.stickerMessage ? "[sticker]" : null) ||
    null
  );
}

export const Route = createFileRoute("/api/public/whatsapp/inbound")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        console.log("[whatsapp/inbound] hit", { ua: request.headers.get("user-agent") });

        const apiKey = request.headers.get("apikey");
        if (!apiKey || apiKey !== process.env.EVOLUTION_API_KEY) {
          console.warn("[whatsapp/inbound] unauthorized", { hasKey: !!apiKey });
          return new Response("unauthorized", { status: 401 });
        }

        let payload: any;
        try { payload = await request.json(); } catch {
          console.warn("[whatsapp/inbound] bad json");
          return new Response("bad json", { status: 400 });
        }

        const event = String(payload.event ?? "").toLowerCase();
        const instance = String(payload.instance ?? "");
        console.log("[whatsapp/inbound] payload", { event, instance });

        if (event !== "messages.upsert") return new Response("ignored");
        if (!instance) return new Response("missing instance", { status: 400 });

        const { data: ch } = await supabaseAdmin
          .from("channels")
          .select("id, company_id")
          .eq("evolution_instance", instance)
          .single();
        if (!ch) {
          console.warn("[whatsapp/inbound] unknown instance", { instance });
          return new Response("unknown instance", { status: 404 });
        }
        console.log("[whatsapp/inbound] channel matched", { channelId: ch.id });

        const items = Array.isArray(payload.data) ? payload.data : [payload.data];
        console.log("[whatsapp/inbound] items", { count: items.length });
        let processed = 0;
        for (const item of items) {
          if (!item?.key) { console.log("[whatsapp/inbound] skip: no key"); continue; }
          if (item.key.fromMe) { console.log("[whatsapp/inbound] skip: fromMe"); continue; }
          const jid: string = item.key.remoteJid ?? "";
          if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") {
            console.log("[whatsapp/inbound] skip: jid", { jid });
            continue;
          }
          const waId = jid.split("@")[0];
          const text = extractText(item.message) ?? "[mídia]";
          const pushName: string | null = item.pushName ?? null;

          const { data: contact } = await supabaseAdmin
            .from("contacts")
            .upsert({
              company_id: ch.company_id,
              wa_id: waId,
              phone: waId,
              name: pushName,
            }, { onConflict: "company_id,wa_id" })
            .select("id")
            .single();
          if (!contact) continue;

          const { data: existing } = await supabaseAdmin
            .from("tickets")
            .select("id, unread_count")
            .eq("company_id", ch.company_id)
            .eq("contact_id", contact.id)
            .neq("status", "closed")
            .maybeSingle();

          let ticketId = existing?.id;
          if (!ticketId) {
            const { data: t } = await supabaseAdmin
              .from("tickets")
              .insert({
                company_id: ch.company_id,
                contact_id: contact.id,
                channel_id: ch.id,
                status: "open",
                unread_count: 1,
              })
              .select("id")
              .single();
            ticketId = t?.id;
          } else {
            await supabaseAdmin
              .from("tickets")
              .update({
                unread_count: (existing!.unread_count ?? 0) + 1,
                last_message_at: new Date().toISOString(),
              })
              .eq("id", ticketId);
          }
          if (!ticketId) continue;

          const msgId = item.key.id ?? null;
          const { error: msgErr } = await supabaseAdmin.from("messages").insert({
            company_id: ch.company_id,
            ticket_id: ticketId,
            direction: "inbound",
            body: text,
            wa_message_id: msgId,
          });
          if (msgErr && !/duplicate key/i.test(msgErr.message)) {
            console.error("[whatsapp/inbound] insert message failed", msgErr);
          } else {
            processed++;
            console.log("[whatsapp/inbound] message stored", { ticketId, waId });
          }
        }

        console.log("[whatsapp/inbound] done", { processed });
        return new Response("ok");
      },
    },
  },
});
