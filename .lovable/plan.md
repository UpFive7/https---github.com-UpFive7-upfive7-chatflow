
# Plano: CRM de atendimento (Lovable) + Worker Baileys (VPS)

Construímos um sistema novo, estilo WhaTicket, dividido em duas partes que conversam entre si.

## Arquitetura

```text
┌──────────────────────────────┐         ┌────────────────────────────┐
│   LOVABLE (esta app)         │         │   VPS (worker Node)        │
│                              │         │                            │
│  • UI React (TanStack)       │  HTTPS  │  • Baileys (WhatsApp Web)  │
│  • Auth (Lovable Cloud)      │ ◄─────► │  • Sessão .auth/ em disco  │
│  • Postgres (tickets, msgs)  │ webhook │  • Express minimalista     │
│  • Server functions (API)    │         │  • Reconexão automática    │
│  • Realtime (Supabase)       │         │  • PM2 + systemd           │
└──────────────────────────────┘         └────────────────────────────┘
        ▲                                          │
        │ recebe mensagem nova (webhook)           │
        └──────────────────────────────────────────┘
        envia mensagem (HTTP POST do Lovable → worker)
```

**Divisão clara:**
- **Lovable** = cérebro (UI, dados, regras, autenticação, dashboards).
- **VPS** = só o "modem WhatsApp" (Baileys + sessão).

Vantagem: você itera a UI/regras aqui em segundos; o VPS quase nunca muda.

## Módulos da v1 no Lovable

1. **Auth + multi-tenant** — empresas, usuários, papéis (admin/agente), RLS por empresa.
2. **Contatos** — sincronizam do WhatsApp via webhook.
3. **Tickets/conversas** — inbox, atribuição, status (aberto/pendente/fechado), tags.
4. **Chat em tempo real** — Supabase Realtime nas mensagens.
5. **Filas e respostas rápidas**.
6. **Dashboard** — TMA, volume por agente, por fila.
7. **Configurações de canal** — cadastrar URL/token do worker, ver QR Code, status da sessão.

## Worker no VPS (entregue como pacote pronto)

Vou gerar, dentro de `/mnt/documents/whaticket-worker/`:
- `server.js` (Express + Baileys)
- Endpoints:
  - `GET /qr` → devolve QR Code para parear
  - `GET /status` → conectado/desconectado
  - `POST /send` → envia mensagem (texto/mídia)
  - `POST /logout` → desloga sessão
- Webhook outbound: a cada mensagem recebida, faz `POST` no Lovable em `/api/public/whatsapp/inbound` (com HMAC para segurança).
- `Dockerfile` + `docker-compose.yml` + `README` com passo a passo de deploy (1 comando para subir).

## Segurança

- **HMAC compartilhado** entre Lovable e worker (header `X-Signature`).
- Endpoint `/api/public/whatsapp/inbound` no Lovable valida assinatura antes de aceitar.
- Worker só aceita POST de IPs que tenham o token correto.
- **RLS** em todas as tabelas por `company_id` (`auth.uid()` → `user_roles`).
- Roles em tabela separada (`user_roles` + função `has_role`), nunca no profile.

## Stack técnica

- **Lovable Cloud** (Postgres, Auth, Storage, Realtime).
- **TanStack Start** (server functions para API).
- **shadcn/ui + Tailwind** (UI).
- **Worker:** Node 20 + `@whiskeysockets/baileys` + Express + Pino, no VPS via Docker.

## Entregáveis por fase

**Fase 1 — Base (esta primeira implementação)**
- Schema Postgres (empresas, profiles, user_roles, contacts, tickets, messages, queues, tags, channels).
- RLS multi-tenant completa.
- Auth (email/senha + Google).
- UI: login, layout com sidebar, página de contatos, página de tickets (inbox + conversa), página de configurações de canal.
- Endpoint público `/api/public/whatsapp/inbound` (recebe webhook do worker).
- Server function `sendWhatsAppMessage` (chama worker).
- Pacote do worker pronto em `/mnt/documents/`.

**Fase 2 — Refinamento (próximas iterações)**
- Filas, tags, respostas rápidas, atribuição automática.
- Dashboard com métricas.
- Upload de mídia (Storage).
- Notificações realtime.

**Fase 3 — Deploy**
- Você pega o ZIP do worker, sobe no VPS (`docker compose up -d`), pareia o QR.
- Conecta a URL do worker nas configurações dentro do Lovable.
- Publica o Lovable (botão Publish) → sistema no ar.

## O que vai precisar de você

- **Agora:** aprovar este plano.
- **Depois da Fase 1:** um VPS (Ubuntu 22.04, 2GB RAM mínimo) com Docker para rodar o worker.
- **Antes da Fase 2:** decidir se quer multi-tenant aberto a vários clientes ou single-tenant (só sua empresa). Plano atual assume multi-tenant.

## Riscos a saber

- **Baileys é não oficial** — risco de ban do número WhatsApp (médio). É o mesmo risco do WhaTicket original; nada que possamos eliminar.
- **VPS precisa ficar ligado 24/7** — qualquer queda derruba o canal (mas a UI continua funcionando).
- **Migração futura para API oficial Meta** fica fácil: basta trocar a chamada do `sendWhatsAppMessage` e o webhook inbound.
