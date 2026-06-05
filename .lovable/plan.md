## O que muda

Hoje o sistema espera um worker rodando no seu VPS (Baileys + Express). Vamos remover essa dependência e falar **direto com a Evolution API** que você já subiu em `https://apiwp.upfive7.com.br`.

A Evolution faz tudo o que o worker fazia (QR, envio, recebimento via webhook), então você não precisa subir mais nada no VPS — só a Evolution já é suficiente.

## Passos

### 1. Guardar credenciais da Evolution
Salvar como secrets do backend (servidor):
- `EVOLUTION_URL` = `https://apiwp.upfive7.com.br`
- `EVOLUTION_API_KEY` = `e5cs9gjxyzz8un1ffyjz9euel3b2v88c`

### 2. Banco — ajustar tabela `channels`
- Adicionar coluna `evolution_instance text` (nome da instância na Evolution, ex: `atendimento-01`)
- Tornar `worker_url` e `worker_token` nullable (não vamos mais usar)

### 3. Backend — reescrever as funções para chamar a Evolution

**`src/lib/channels.functions.ts`** (substitui as chamadas ao worker):
- `createChannel` (novo): cria registro no banco + faz `POST /instance/create` na Evolution com:
  - `instanceName`, `integration: "WHATSAPP-BAILEYS"`, `qrcode: true`
  - webhook apontando para `https://crmup.lovable.app/api/public/whatsapp/inbound`
  - eventos: `MESSAGES_UPSERT`, `CONNECTION_UPDATE`
- `getChannelStatus` → `GET /instance/connectionState/{instance}`
- `getChannelQr` → `GET /instance/connect/{instance}` (retorna base64 do QR)
- `logoutChannel` → `DELETE /instance/logout/{instance}`
- `deleteChannel` → `DELETE /instance/delete/{instance}` + remove do banco

**`src/lib/whatsapp.functions.ts`** (envio):
- Trocar `POST {worker}/send` por `POST {EVOLUTION_URL}/message/sendText/{instance}` com header `apikey` e body `{ number, text }`

### 4. Webhook inbound — `src/routes/api/public/whatsapp/inbound.ts`
A Evolution manda payload assim:
```json
{ "event": "messages.upsert", "instance": "atendimento-01",
  "data": { "key": { "remoteJid": "...", "fromMe": false, "id": "..." },
            "pushName": "...", "message": { "conversation": "oi" } } }
```
- Autenticar pelo header `apikey` (compara com `EVOLUTION_API_KEY`)
- Localizar o canal pelo `instance` (campo `evolution_instance`)
- Ignorar `fromMe: true` e grupos (`@g.us`)
- Extrair texto de `conversation` / `extendedTextMessage.text` / `imageMessage.caption`
- Upsert de contato + ticket + mensagem (mesma lógica de hoje)

### 5. Frontend — `src/routes/_app/channels.tsx`
Formulário "Novo canal" simplifica para:
- **Nome** (label amigável, ex: "Atendimento Principal")
- **Nome da instância** (slug que vai pra Evolution, ex: `atendimento-01`) — ou botão "gerar automaticamente"

Os campos **URL do worker** e **Worker Token** somem da tela.

### 6. Limpeza
- Apagar a pasta `worker/` inteira (não precisa mais de VPS com Docker)
- Atualizar `.lovable/plan.md`

## Como fica pra você usar

1. Eu peço os 2 secrets (`EVOLUTION_URL`, `EVOLUTION_API_KEY`) — você cola.
2. Você vai em **Canais → Novo canal**, dá um nome, e o Lovable cria a instância na sua Evolution automaticamente.
3. Clica em **Conectar** → aparece o QR → escaneia no celular.
4. Mensagens recebidas caem em **Tickets** em tempo real (a Evolution chama o webhook do Lovable).
5. Pra mandar mensagem, é só responder no ticket — o Lovable chama `/message/sendText` na Evolution.

**Zero configuração no VPS além da Evolution que você já tem rodando.**

Posso seguir?