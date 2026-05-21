import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Worker posts: { channelId, waId, name?, phone?, body, waMessageId, timestamp }
// Header: X-Signature = hex(hmac_sha256(workerToken, rawBody))
export const Route = createFileRoute("/api/public/whatsapp/inbound")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const sig = request.headers.get("x-signature") ?? "";
        let payload: any;
        try { payload = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }

        const channelId = String(payload.channelId ?? "");
        if (!channelId) return new Response("missing channelId", { status: 400 });

        const { data: ch } = await supabaseAdmin
          .from("channels")
          .select("id, company_id, worker_token")
          .eq("id", channelId).single();
        if (!ch?.worker_token) return new Response("unknown channel", { status: 404 });

        const expected = createHmac("sha256", ch.worker_token).update(raw).digest("hex");
        try {
          if (!timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))) {
            return new Response("invalid signature", { status: 401 });
          }
        } catch { return new Response("invalid signature", { status: 401 }); }

        const waId = String(payload.waId ?? "");
        if (!waId) return new Response("missing waId", { status: 400 });

        // Upsert contact
        const { data: contact } = await supabaseAdmin
          .from("contacts")
          .upsert({
            company_id: ch.company_id, wa_id: waId,
            phone: payload.phone ?? null, name: payload.name ?? null,
          }, { onConflict: "company_id,wa_id" })
          .select("id").single();
        if (!contact) return new Response("contact failed", { status: 500 });

        // Find or create open ticket
        const { data: existing } = await supabaseAdmin
          .from("tickets").select("id, unread_count")
          .eq("company_id", ch.company_id).eq("contact_id", contact.id)
          .neq("status", "closed").maybeSingle();

        let ticketId = existing?.id;
        if (!ticketId) {
          const { data: t } = await supabaseAdmin.from("tickets").insert({
            company_id: ch.company_id, contact_id: contact.id, channel_id: ch.id,
            status: "open", unread_count: 1,
          }).select("id").single();
          ticketId = t?.id;
        } else {
          await supabaseAdmin.from("tickets").update({
            unread_count: (existing!.unread_count ?? 0) + 1,
            last_message_at: new Date().toISOString(),
          }).eq("id", ticketId);
        }
        if (!ticketId) return new Response("ticket failed", { status: 500 });

        const { error: msgErr } = await supabaseAdmin.from("messages").insert({
          company_id: ch.company_id, ticket_id: ticketId, direction: "inbound",
          body: payload.body ?? null, wa_message_id: payload.waMessageId ?? null,
        });
        // duplicate (idempotency via unique index) is fine
        if (msgErr && !/duplicate key/i.test(msgErr.message)) {
          return new Response("message failed", { status: 500 });
        }

        return new Response("ok");
      },
    },
  },
});
