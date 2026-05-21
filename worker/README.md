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
ssh usuario@meuvps && cd /opt/atende-worker
```

### 3. Crie o canal no Lovable PRIMEIRO
- Acesse **Canais → Novo canal**
- Preencha **Nome** e cole um `WORKER_TOKEN` gerado por você (`openssl rand -hex 32`)
- `worker_url` = `http://IP_DO_VPS:3000` (ou domínio HTTPS — recomendado)
- Salve. **Copie o ID do canal recém-criado** (aparece na lista).

### 4. Configure o worker
```bash
cp .env.example .env
nano .env
# Preencha:
#   LOVABLE_URL    = URL publicada do seu app
#   WORKER_TOKEN   = mesmo token colado no Lovable
#   CHANNEL_ID     = UUID do canal copiado acima
```

### 5. Suba
```bash
docker compose up -d --build
docker compose logs -f worker
```

### 6. Conecte
- Volte ao Lovable em **Canais → [seu canal] → Conectar**
- Escaneie o QR code com o WhatsApp do celular
- Status muda para **connected**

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

| Método | Path      | Auth              | Descrição                              |
|--------|-----------|-------------------|----------------------------------------|
| GET    | /healthz  | público           | Healthcheck                            |
| GET    | /status   | X-Worker-Token    | Status + número conectado              |
| GET    | /qr       | X-Worker-Token    | QR code (data URL PNG) se aguardando   |
| POST   | /send     | X-Worker-Token    | `{ to, text }`                         |
| POST   | /logout   | X-Worker-Token    | Encerra sessão e gera novo QR          |

## Webhook outbound

Ao receber mensagem, o worker faz `POST` para
`${LOVABLE_URL}/api/public/whatsapp/inbound` com header
`X-Signature: <hmac sha256 hex(WORKER_TOKEN, rawBody)>`.

## Multi-número

Suba vários containers, um por número:
```yaml
services:
  worker-1: { build: ., ports: ["3001:3000"], env_file: .env.1, volumes: ["./sessions-1:/app/sessions"] }
  worker-2: { build: ., ports: ["3002:3000"], env_file: .env.2, volumes: ["./sessions-2:/app/sessions"] }
```
