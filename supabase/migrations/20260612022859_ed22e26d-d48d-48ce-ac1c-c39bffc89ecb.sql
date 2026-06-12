
-- Mesclar tickets duplicados do mesmo contato: mantém o mais antigo, move mensagens para ele
WITH ranked AS (
  SELECT id, contact_id, company_id,
    ROW_NUMBER() OVER (PARTITION BY company_id, contact_id ORDER BY created_at ASC) AS rn,
    FIRST_VALUE(id) OVER (PARTITION BY company_id, contact_id ORDER BY created_at ASC) AS keep_id
  FROM public.tickets
),
to_merge AS (
  SELECT id AS dup_id, keep_id FROM ranked WHERE rn > 1
)
UPDATE public.messages m
SET ticket_id = tm.keep_id
FROM to_merge tm
WHERE m.ticket_id = tm.dup_id;

WITH ranked AS (
  SELECT id,
    ROW_NUMBER() OVER (PARTITION BY company_id, contact_id ORDER BY created_at ASC) AS rn
  FROM public.tickets
)
DELETE FROM public.tickets t USING ranked r WHERE t.id = r.id AND r.rn > 1;

-- Índice único: um ticket aberto/pendente por contato
CREATE UNIQUE INDEX IF NOT EXISTS tickets_one_open_per_contact
  ON public.tickets (company_id, contact_id)
  WHERE status <> 'closed';
