## Diagnóstico

Olhei o webhook (`src/routes/api/public/whatsapp/inbound.ts`) e a tela (`src/routes/_app/tickets.tsx`). Encontrei 3 causas para os sintomas:

1. **Mensagem enviada pelo celular não aparece no CRM**
   O webhook hoje faz `if (fromMe) continue;` — ou seja, descarta tudo que o operador envia pelo app oficial do WhatsApp. Por isso só aparecem mensagens recebidas.

2. **Mesma pessoa abre várias conversas**
   O lookup do ticket é `.neq("status", "closed")`. Quando um atendimento é fechado e o cliente volta a falar, abre um ticket novo do zero, sem histórico — parece uma "nova conversa" a cada interação. Além disso, há risco de race quando duas mensagens chegam quase juntas (não temos UNIQUE em `(company_id, contact_id, status='open')`).

3. **UX não parece WhatsApp**
   Lista não mostra prévia da última mensagem, não há agrupamento por data, header simples, sem indicador de "enviado pelo celular vs CRM".

## Plano

### 1. Conversa única por contato (estilo WhatsApp)
- Webhook: ao receber mensagem, procurar **qualquer** ticket do contato (não só não-fechado). Se o último estiver `closed`, **reabrir** (status → `open`) em vez de criar outro. Só cria ticket novo se o contato nunca teve um.
- Adicionar índice parcial único `(company_id, contact_id) WHERE status <> 'closed'` para evitar duplicatas por race.
- Migração SQL: limpar duplicatas existentes (mesclar mensagens no ticket mais antigo do mesmo contato) antes de criar o índice.

### 2. Sincronizar mensagens enviadas pelo celular
- No webhook, quando `fromMe = true`:
  - identificar contato pelo `jid` do chat (não pelo remetente),
  - localizar/reabrir o ticket do contato,
  - inserir como `direction: 'outbound'` com `sent_by_user_id = null` (marca "enviado externamente"),
  - **não** incrementar `unread_count`.
- Deduplicar pelo `wa_message_id` (índice único já existe) para não duplicar com o que o CRM já inseriu ao enviar via `/send/text`.

### 3. Refinar UI estilo WhatsApp (somente front)
- **Lista de conversas**: mostrar prévia da última mensagem + horário relativo (HH:mm hoje, "ontem", dd/mm). Buscar `last_message` via subquery/join no `useQuery`.
- **Conversa**: separadores de data ("Hoje", "Ontem", "12/06/2026"), avatar no header, status "online/visto por último" usando `channels.last_seen_at`.
- **Bolhas**: outbound do CRM = primary; outbound do celular = primary mais claro com legenda "via celular"; inbound = card branco. Tick simples ✓ no canto.
- **Composer**: manter anexos, adicionar atalho de emoji básico (opcional, só se rápido).

### 4. Realtime
Já temos subscription em `tickets` e `messages`. Manter, só garantir que reabertura de ticket dispara invalidação (já dispara via UPDATE).

## Arquivos a alterar
- `supabase/migrations/<novo>.sql` — dedup + índice único parcial.
- `src/routes/api/public/whatsapp/inbound.ts` — processar `fromMe`, reabrir ticket fechado.
- `src/routes/_app/tickets.tsx` — preview da última mensagem, separadores de data, header, bolhas.

## Fora de escopo
- Reações, respostas citadas, encaminhamento, grupos (`@g.us` continua ignorado).
- Status de entrega/leitura (✓✓ azul) — exigiria mapear eventos `MESSAGES_UPDATE` da Evolution; posso fazer numa próxima.

Confirma que posso seguir?