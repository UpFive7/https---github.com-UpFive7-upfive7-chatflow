## Próximos passos — Fase 2 e Worker Baileys

A Fase 1 (schema, auth, tickets, contatos, canais, webhook inbound, server function de envio) já está no ar. Agora vou entregar **o pacote do worker para o VPS** + **melhorias na UI** para o fluxo ficar utilizável de ponta a ponta.

### 1. Pacote do Worker Baileys (entregue como arquivos prontos no repo, pasta `worker/`)

```
worker/
├── server.js          # Express + Baileys + webhook outbound
├── package.json
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md          # passo a passo de deploy no VPS
```

Endpoints do worker:
- `GET  /qr`      → retorna QR code (base64/png) para parear
- `GET  /status`  → `connected | disconnected | qr`
- `POST /send`    → `{ to, body, mediaUrl? }` (autenticado via header `X-Token`)
- `POST /logout`  → encerra sessão
- **Outbound**: ao receber mensagem, faz `POST` para `{LOVABLE_URL}/api/public/whatsapp/inbound` com header `X-Signature` (HMAC SHA256 do body usando `HMAC_SECRET`)

Variáveis do worker (`.env`):
- `PORT`, `LOVABLE_URL`, `HMAC_SECRET`, `WORKER_TOKEN`, `CHANNEL_ID`, `COMPANY_ID`

Sessão Baileys persistida em volume Docker (`./sessions:/app/sessions`).

### 2. Melhorias na UI (Lovable)

- **Página `/channels`**: botão "Conectar" → busca `/qr` do worker e exibe o QR; polling de `/status` a cada 3s; mostra número conectado e botão "Desconectar".
- **Página `/tickets`**: 
  - Filtros por status (open / pending / closed) e fila.
  - Botão "Resolver" no header da conversa.
  - Indicador de não lidas (badge no item da lista).
  - Auto-scroll para última mensagem.
- **Página `/contacts`**: busca por nome/telefone + botão "Iniciar conversa".
- **Página `/queues`** (nova): CRUD de filas (admin).
- **Página `/tags`** (nova): CRUD de tags + aplicar tag em ticket.
- **Página `/dashboard`** (nova, rota `/`): cards com tickets abertos, mensagens hoje, contatos novos, gráfico simples.

### 3. Fluxo de teste end-to-end

1. Usuário faz signup → vira admin da própria empresa.
2. Vai em `/channels` → cria canal com `worker_url` e `worker_token`.
3. Sobe worker no VPS (Docker) com `CHANNEL_ID` correspondente.
4. Clica "Conectar" → escaneia QR no celular.
5. Mensagem recebida no WhatsApp → worker → webhook Lovable → aparece em `/tickets` em tempo real.
6. Responde pela UI → server function → POST no worker → Baileys envia.

### Detalhes técnicos

- Worker em Node 20, `@whiskeysockets/baileys` mais recente, `express`, `pino`, `qrcode`.
- HMAC: `crypto.createHmac('sha256', secret).update(rawBody).digest('hex')` — comparação `timingSafeEqual` dos dois lados.
- Idempotência: `messages.wa_message_id UNIQUE` por empresa para evitar duplicatas em reenvios do webhook.
- Worker mono-canal (1 container = 1 número). Multi-número = vários containers com `CHANNEL_ID` diferentes.

### O que NÃO entra nesta fase

- Upload de mídia (áudio/imagem) — fica para Fase 3.
- Chatbot / fluxos automáticos.
- Relatórios avançados.
- Campanhas em massa.

### Pergunta antes de começar

Quer que eu entregue tudo isso de uma vez (worker + todas as páginas novas), ou prefere fatiado — primeiro o **worker + QR funcionando em `/channels`** (para você já testar a conexão real), e depois filas/tags/dashboard?
