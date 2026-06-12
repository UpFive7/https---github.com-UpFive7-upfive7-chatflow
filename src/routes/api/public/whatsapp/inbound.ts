import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// ─────────────────────────────────────────────────────────────────────────────
// Evolution GO webhook receiver.
// URL: /api/public/whatsapp/inbound?token=<instance_token>
//
// Auth: the per-instance token is in the query string (the URL itself is the
// shared secret created when we provisioned the instance).
//
// Payload (Evolution GO, simplified):
//   { event: "MESSAGE" | "CONNECTION" | "QRCODE",
//     instance: "<name>",
//     data: {  // for MESSAGE
//       Info: { Chat: "<jid>", IsFromMe: bool, PushName: "...", ID: "...", Timestamp: 0 },
//       Message: { Conversation, ExtendedTextMessage:{Text}, ImageMessage:{Caption}, ... }
//     }
//   }
// ─────────────────────────────────────────────────────────────────────────────

function extractText(msg: any): string | null {
  if (!msg) return null;
  return (
    msg.Conversation ||
    msg.conversation ||
    msg.ExtendedTextMessage?.Text ||
    msg.extendedTextMessage?.text ||
    msg.ImageMessage?.Caption ||
    msg.imageMessage?.caption ||
    msg.VideoMessage?.Caption ||
    msg.videoMessage?.caption ||
    msg.DocumentMessage?.Caption ||
    msg.documentMessage?.caption ||
    (msg.AudioMessage || msg.audioMessage ? "[áudio]" : null) ||
    (msg.ImageMessage || msg.imageMessage ? "[imagem]" : null) ||
    (msg.VideoMessage || msg.videoMessage ? "[vídeo]" : null) ||
    (msg.DocumentMessage || msg.documentMessage ? "[documento]" : null) ||
    (msg.StickerMessage || msg.stickerMessage ? "[sticker]" : null) ||
    null
  );
}

function pick<T = any>(o: any, ...keys: string[]): T | undefined {
  for (const k of keys) if (o && o[k] !== undefined) return o[k];
  return undefined;
}

export const Route = createFileRoute("/api/public/whatsapp/inbound")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token");
        console.log("[whatsapp/inbound] hit", { hasToken: !!token, ua: request.headers.get("user-agent") });

        if (!token) return new Response("missing token", { status: 401 });

        const { data: ch } = await supabaseAdmin
          .from("channels")
          .select("id, company_id, evolution_instance")
          .eq("evolution_token", token)
          .maybeSingle();
        if (!ch) {
          console.warn("[whatsapp/inbound] unknown token");
          return new Response("unauthorized", { status: 401 });
        }

        let payload: any;
        try { payload = await request.json(); } catch {
          return new Response("bad json", { status: 400 });
        }

        const event = String(payload.event ?? "").toUpperCase().replace(/[._-]/g, "_");
        console.log("[whatsapp/inbound] event", { event, channelId: ch.id });

        // Connection state updates → keep channels.status fresh
        if (event === "CONNECTION" || event === "CONNECTION_UPDATE") {
          const d = payload.data ?? {};
          const connected = d.Connected ?? d.connected;
          const loggedIn = d.LoggedIn ?? d.loggedIn;
          const status = connected && loggedIn ? "connected" : connected || loggedIn ? "connecting" : "disconnected";
          await supabaseAdmin.from("channels").update({
            status,
            last_seen_at: new Date().toISOString(),
            phone_number: d.Name ?? d.name ?? undefined,
          }).eq("id", ch.id);
          return new Response("ok");
        }

        if (event !== "MESSAGE" && event !== "MESSAGES_UPSERT") return new Response("ignored");

        const items = Array.isArray(payload.data) ? payload.data : [payload.data];
        let processed = 0;
        for (const item of items) {
          if (!item) continue;
          const info = pick<any>(item, "Info", "info", "key") ?? {};
          const fromMe = pick<boolean>(info, "IsFromMe", "isFromMe", "fromMe") ?? false;

          const jid: string =
            pick<string>(info, "Chat", "chat", "RemoteJid", "remoteJid", "RemoteJID", "remoteJid") ?? "";
          if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") {
            console.log("[whatsapp/inbound] skip jid", { jid });
            continue;
          }
          const waId = jid.split("@")[0];
          const pushName: string | null = pick<string>(info, "PushName", "pushName") ?? item.pushName ?? null;
          const msgId: string | null = pick<string>(info, "ID", "Id", "id") ?? null;

          const msg = pick<any>(item, "Message", "message") ?? {};
          const text = extractText(msg) ?? "[mídia]";

          const { data: contact } = await supabaseAdmin
            .from("contacts")
            .upsert({
              company_id: ch.company_id,
              wa_id: waId,
              phone: waId,
              name: fromMe ? undefined : pushName,
            }, { onConflict: "company_id,wa_id" })
            .select("id")
            .single();
          if (!contact) continue;

          // Buscar QUALQUER ticket do contato (mais recente). Reabrir se fechado.
          const { data: existing } = await supabaseAdmin
            .from("tickets")
            .select("id, unread_count, status")
            .eq("company_id", ch.company_id)
            .eq("contact_id", contact.id)
            .order("last_message_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          let ticketId = existing?.id;
          const nowIso = new Date().toISOString();
          if (!ticketId) {
            const { data: t } = await supabaseAdmin
              .from("tickets")
              .insert({
                company_id: ch.company_id,
                contact_id: contact.id,
                channel_id: ch.id,
                status: "open",
                unread_count: fromMe ? 0 : 1,
                last_message_at: nowIso,
              })
              .select("id")
              .single();
            ticketId = t?.id;
          } else {
            const patch: { last_message_at: string; status?: "open"; unread_count?: number } = { last_message_at: nowIso };
            if (existing!.status === "closed") patch.status = "open";
            if (!fromMe) patch.unread_count = (existing!.unread_count ?? 0) + 1;
            await supabaseAdmin.from("tickets").update(patch).eq("id", ticketId);
          }
          if (!ticketId) continue;

          const { error: msgErr } = await supabaseAdmin.from("messages").insert({
            company_id: ch.company_id,
            ticket_id: ticketId,
            direction: fromMe ? "outbound" : "inbound",
            body: text,
            wa_message_id: msgId,
          });
          if (msgErr && !/duplicate key/i.test(msgErr.message)) {
            console.error("[whatsapp/inbound] insert failed", msgErr);
          } else {
            processed++;
          }
        }

        console.log("[whatsapp/inbound] done", { processed });
        return new Response("ok");
      },
    },
  },
});
