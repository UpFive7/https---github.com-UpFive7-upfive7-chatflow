-- Idempotência de mensagens vindas do WhatsApp (evita duplicatas em reenvios do webhook)
CREATE UNIQUE INDEX IF NOT EXISTS messages_company_wa_msg_unique
  ON public.messages (company_id, wa_message_id)
  WHERE wa_message_id IS NOT NULL;

-- Índice para queries por ticket
CREATE INDEX IF NOT EXISTS messages_ticket_created_idx
  ON public.messages (ticket_id, created_at);

-- Índice de busca por contato
CREATE INDEX IF NOT EXISTS contacts_company_wa_idx
  ON public.contacts (company_id, wa_id);
