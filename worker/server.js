/**
 * Atende Worker — Baileys + webhook
 * 1 container = 1 número de WhatsApp = 1 channel_id no Lovable
 *
 * O WORKER_TOKEN serve para duas coisas:
 *  - autenticar requisições vindas do Lovable (header X-Worker-Token)
 *  - assinar o webhook inbound enviado ao Lovable (HMAC SHA256)
 */
import express from "express";
import pino from "pino";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import qrcode from "qrcode";
import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";

const {
  PORT = 3000,
  LOVABLE_URL,
  WORKER_TOKEN,
  CHANNEL_ID,
  SESSION_DIR = "./sessions",
} = process.env;

if (!LOVABLE_URL || !WORKER_TOKEN || !CHANNEL_ID) {
  console.error("Missing required env vars: LOVABLE_URL, WORKER_TOKEN, CHANNEL_ID");
  process.exit(1);
}

const logger = pino({ level: "info" });
fs.mkdirSync(SESSION_DIR, { recursive: true });

let sock = null;
let currentQr = null;
let status = "disconnected"; // disconnected | qr | connected
let phoneNumber = null;

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(path.join(SESSION_DIR, CHANNEL_ID));
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: "warn" }),
    browser: ["Atende", "Chrome", "1.0"],
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (u) => {
    const { connection, lastDisconnect, qr } = u;
    if (qr) {
      currentQr = qr;
      status = "qr";
      logger.info("QR generated");
    }
    if (connection === "open") {
      currentQr = null;
      status = "connected";
      phoneNumber = sock.user?.id?.split(":")[0] ?? null;
      logger.info({ phoneNumber }, "connected");
    } else if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      status = "disconnected";
      logger.warn({ code }, "connection closed");
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(start, 2000);
      } else {
        fs.rmSync(path.join(SESSION_DIR, CHANNEL_ID), { recursive: true, force: true });
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const m of messages) {
      if (!m.message || m.key.fromMe) continue;
      const jid = m.key.remoteJid;
      if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") continue;
      const text =
        m.message.conversation ||
        m.message.extendedTextMessage?.text ||
        m.message.imageMessage?.caption ||
        m.message.videoMessage?.caption ||
        "[mídia]";
      const pushName = m.pushName ?? null;
      const waId = jid.split("@")[0];

      // camelCase para casar com o webhook /api/public/whatsapp/inbound
      const payload = {
        channelId: CHANNEL_ID,
        waId,
        phone: waId,
        name: pushName,
        body: text,
        waMessageId: m.key.id,
        timestamp: Number(m.messageTimestamp ?? Math.floor(Date.now() / 1000)),
      };
      await forwardInbound(payload);
    }
  });
}

async function forwardInbound(payload) {
  const raw = JSON.stringify(payload);
  const signature = crypto.createHmac("sha256", WORKER_TOKEN).update(raw).digest("hex");
  try {
    const r = await fetch(`${LOVABLE_URL.replace(/\/$/, "")}/api/public/whatsapp/inbound`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Signature": signature },
      body: raw,
    });
    if (!r.ok) logger.error({ status: r.status, body: await r.text().catch(() => "") }, "inbound webhook failed");
  } catch (e) {
    logger.error({ err: e.message }, "inbound webhook unreachable");
  }
}

// ---- HTTP API ----
const app = express();
app.use(express.json({ limit: "2mb" }));

function auth(req, res, next) {
  if (req.header("X-Worker-Token") !== WORKER_TOKEN) return res.status(401).json({ error: "unauthorized" });
  next();
}

app.get("/status", auth, (_req, res) => {
  res.json({ status, phoneNumber, channelId: CHANNEL_ID });
});

app.get("/qr", auth, async (_req, res) => {
  if (!currentQr) return res.json({ status, qr: null });
  const dataUrl = await qrcode.toDataURL(currentQr);
  res.json({ status, qr: dataUrl });
});

app.post("/send", auth, async (req, res) => {
  const { to, text } = req.body ?? {};
  if (!to || !text) return res.status(400).json({ error: "to and text required" });
  if (!sock || status !== "connected") return res.status(503).json({ error: "not connected" });
  const jid = to.includes("@") ? to : `${to}@s.whatsapp.net`;
  try {
    const result = await sock.sendMessage(jid, { text });
    res.json({ ok: true, id: result?.key?.id });
  } catch (e) {
    logger.error({ err: e.message }, "send failed");
    res.status(500).json({ error: e.message });
  }
});

app.post("/logout", auth, async (_req, res) => {
  try {
    await sock?.logout();
  } catch {}
  fs.rmSync(path.join(SESSION_DIR, CHANNEL_ID), { recursive: true, force: true });
  status = "disconnected";
  phoneNumber = null;
  currentQr = null;
  setTimeout(start, 500);
  res.json({ ok: true });
});

app.get("/healthz", (_req, res) => res.json({ ok: true, status }));

app.listen(PORT, () => logger.info(`worker listening on :${PORT} channel=${CHANNEL_ID}`));
start().catch((e) => {
  logger.error(e);
  process.exit(1);
});
