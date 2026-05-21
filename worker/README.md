# Atende Worker (Baileys)

Worker WhatsApp para o Atende CRM. **1 container = 1 número.**

## Deploy no VPS (Ubuntu 22.04+)

### 1. Pré-requisitos
```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker
```

### 2. Copie esta pasta para o VPS
```bash
scp -r worker/ usuario@meuvps:/opt/atende-worker
ssh usuario@meuvps
cd /opt/atende-worker
```

### 3. Configure
```bash
cp .env.example .env
# Gere segredos:
echo "HMAC_SECRET=$(openssl rand -hex 32)" >> .env
echo "WORKER_TOKEN=$(openssl rand -hex 32)" >> .env
nano .env   # preencha LOVABLE_URL, CHANNEL_ID, COMPANY_ID
```

> `CHANNEL_ID` e `COMPANY_ID` você pega em **Canais → Novo canal** no Lovable.
> Anote também `HMAC_SECRET` e `WORKER_TOKEN` — você cola eles no Lovable ao criar o canal.

### 4. Suba
```bash
docker compose up -d --build
docker compose logs -f worker
```

### 5. Configure no Lovable
- Vá em **Canais**
- Cole `worker_url` = `http://IP_DO_VPS:3000` (ou um domínio HTTPS via Nginx)
- Cole `WORKER_TOKEN` no campo "Token"
- Cole `HMAC_SECRET` em **Configurações → HMAC do canal**
- Clique **Conectar** → escaneie o QR code

### Recomendado: HTTPS via Nginx + Certbot
```nginx
server {
  listen 443 ssl;
  server_name wa.meudominio.com;
  ssl_certificate     /etc/letsencrypt/live/wa.meudominio.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/wa.meudominio.com/privkey.pem;
  location / { proxy_pass http://127.0.0.1:3000; proxy_http_version 1.1; }
}
```

## Endpoints

| Método | Path      | Descrição                              |
|--------|-----------|----------------------------------------|
| GET    | /healthz  | Healthcheck público                    |
| GET    | /status   | Status atual + número conectado        |
| GET    | /qr       | QR code (data URL PNG) se aguardando   |
| POST   | /send     | `{ to, text }` envia mensagem          |
| POST   | /logout   | Encerra sessão e gera novo QR          |

Todos exceto `/healthz` exigem header `X-Worker-Token: <WORKER_TOKEN>`.

## Webhook outbound

Ao receber mensagem, faz `POST` para `${LOVABLE_URL}/api/public/whatsapp/inbound`
com header `X-Signature: <hmac sha256 hex do body>`.

## Multi-número

Suba vários containers, cada um com seu `CHANNEL_ID` e porta diferente:
```yaml
services:
  worker-1: { ports: ["3001:3000"], env_file: .env.1, ... }
  worker-2: { ports: ["3002:3000"], env_file: .env.2, ... }
```
