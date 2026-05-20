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

    // Load ticket + channel (RLS scopes to company)
    const { data: ticket, error: tErr } = await supabase
      .from("tickets")
      .select("id, company_id, contact_id, channel_id, contacts(wa_id)")
      .eq("id", data.ticketId)
      .single();
    if (tErr || !ticket) return { ok: false as const, error: "Ticket não encontrado" };

    let workerUrl: string | null = null;
    let workerToken: string | null = null;
    if (ticket.channel_id) {
      const { data: ch } = await supabaseAdmin
        .from("channels")
        .select("worker_url, worker_token")
        .eq("id", ticket.channel_id)
        .single();
      workerUrl = ch?.worker_url ?? null;
      workerToken = ch?.worker_token ?? null;
    }

    // Persist outbound message first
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

    await supabaseAdmin.from("tickets").update({ last_message_at: new Date().toISOString() }).eq("id", ticket.id);

    // Forward to worker if configured
    const waId = (ticket as unknown as { contacts: { wa_id: string } }).contacts?.wa_id;
    if (workerUrl && workerToken && waId) {
      try {
        const r = await fetch(`${workerUrl.replace(/\/$/, "")}/send`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Worker-Token": workerToken },
          body: JSON.stringify({ to: waId, text: data.body, messageId: inserted.id }),
        });
        if (!r.ok) {
          console.error("worker /send failed", r.status, await r.text().catch(() => ""));
          return { ok: true as const, warning: "Mensagem salva, mas worker retornou erro" };
        }
      } catch (e) {
        console.error("worker unreachable", e);
        return { ok: true as const, warning: "Worker indisponível — mensagem salva localmente" };
      }
    }

    return { ok: true as const };
  });
