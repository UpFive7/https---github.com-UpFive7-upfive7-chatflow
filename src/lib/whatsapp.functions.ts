import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const sendSchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().min(1).max(4000),
});

export const sendWhatsappMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => sendSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: ticket, error: tErr } = await supabase
      .from("tickets")
      .select("id, company_id, contact_id, channel_id, contacts(wa_id)")
      .eq("id", data.ticketId)
      .single();
    if (tErr || !ticket) return { ok: false as const, error: "Ticket não encontrado" };

    let instance: string | null = null;
    if (ticket.channel_id) {
      const { data: ch } = await supabaseAdmin
        .from("channels")
        .select("evolution_instance")
        .eq("id", ticket.channel_id)
        .single();
      instance = ch?.evolution_instance ?? null;
    }

    const { data: inserted, error: mErr } = await supabaseAdmin
      .from("messages")
      .insert({
        company_id: ticket.company_id,
        ticket_id: ticket.id,
        direction: "outbound",
        body: data.body,
        sent_by_user_id: userId,
      })
      .select("id")
      .single();
    if (mErr) return { ok: false as const, error: mErr.message };

    await supabaseAdmin
      .from("tickets")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", ticket.id);

    const waId = (ticket as unknown as { contacts: { wa_id: string } }).contacts?.wa_id;
    const evoUrl = process.env.EVOLUTION_URL?.replace(/\/$/, "");
    const evoKey = process.env.EVOLUTION_API_KEY;

    if (instance && waId && evoUrl && evoKey) {
      try {
        const r = await fetch(`${evoUrl}/message/sendText/${instance}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: evoKey },
          body: JSON.stringify({ number: waId, text: data.body }),
        });
        if (!r.ok) {
          console.error("Evolution sendText falhou", r.status, await r.text().catch(() => ""));
          return { ok: true as const, warning: "Mensagem salva, mas Evolution retornou erro" };
        }
      } catch (e) {
        console.error("Evolution indisponível", e);
        return { ok: true as const, warning: "Evolution indisponível — mensagem salva localmente" };
      }
    }

    return { ok: true as const, messageId: inserted.id };
  });
