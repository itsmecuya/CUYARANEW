# CUYARA Bot Manager — Backend API Contract

**Original Bot Repository:** https://github.com/itsmecuya/cuyara  
**Developer / Original Creator:** SURYA ALFARIZKY — `@ITSME.CUYA`

---

## 1. Upstream Repository Audit

Direct inspection of `itsmecuya/cuyara` confirmed:

- **Entry point:** `index.js` (`"type": "module"`, Node.js `>=22.0.0`, `"start": "node index.js"`).
- **WhatsApp library:** `@rexxhayanasi/elaina-baileys` (`^1.4.7`), supporting Pairing Code (`config.session.usePairingCode = true`) and QR Code (`false`), stored via `src/lib/system/auth-store.js`.
- **Configuration:** `config.js` merged with `src/settings/*` (`apikey.js`, `message.js`, `message-group.js`, `payment.js`, `pterodactyl.js`, `thumbnail.js`).
- **Plugin loader:** `src/lib/core/plugins.js` (`loadPlugins`, `pluginStore` with `commands`, `aliases`, `categories` Maps). **1,275 plugin files across 34 categories**.
- **Database:** Custom JSON store (`src/lib/data/database.js`) flushing every 5,000 ms to `./database/main` (`users`, `groups`, `settings`, `stats`, `sewa`, `menfess`, `gemini`).
- **Logging:** `src/lib/core/logger.js` + `pino`, with Signal-protocol noise filtering (`LOG_NOISE` set in `index.js`).
- **Lifecycle/Schedulers:** `src/lib/system/scheduler.js`, `notif-scheduler.js`, `auto-jpm.js`, `memory-monitor.js`, `temp-cleaner.js`, `session-cleaner.js`, `cache-cleaner.js`, `data-pruner.js`.
- **Management HTTP/WebSocket Server:** **NOT YET IMPLEMENTED** in upstream `itsmecuya/cuyara`.

> Do not assume the upstream bot serves `/api/v1/*`. A lightweight companion management adapter (for example Express/Fastify + `ws` guarded by Bearer token auth and HTTPS reverse proxy) must run alongside the Node.js bot process on the host server/VPS/Termux.

---

## 2. Authentication & Transport Security

- **Production transport:** HTTPS (`wss://` for WebSocket). Never expose cleartext HTTP to the public internet.
- **Authorization header:** `Authorization: Bearer <API_TOKEN>` on every REST request and WebSocket upgrade request.
- **Sensitive data policy:** Never return WhatsApp Signal keys, `creds.json`, session directories, or server secrets from any endpoint. Redact tokens, passwords, and pairing codes from `/api/v1/logs`.

---

## 3. REST API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/v1/health` | Liveness check (`{ ok, service, version, timestamp }`) |
| `GET` | `/api/v1/bot/status` | Bot process state, WhatsApp link state, uptime, mode, prefix, Node version |
| `POST` | `/api/v1/bot/start` | Start the CUYARA Node.js worker |
| `POST` | `/api/v1/bot/stop` | Stop the CUYARA Node.js worker gracefully |
| `POST` | `/api/v1/bot/restart` | Restart the CUYARA Node.js worker |
| `GET` | `/api/v1/whatsapp/status` | Current WhatsApp pairing & authentication state |
| `GET` | `/api/v1/whatsapp/qr` | Short-lived ephemeral QR payload or pairing code (`Cache-Control: no-store`; never cached to disk) |
| `POST` | `/api/v1/whatsapp/reconnect` | Trigger socket reconnect via `src/connection.js` |
| `GET` | `/api/v1/plugins` | List loaded plugins from `pluginStore` (`id, name, category, description, usage, isEnabled, ...`) |
| `POST` | `/api/v1/plugins/{id}/enable` | Enable plugin command at runtime |
| `POST` | `/api/v1/plugins/{id}/disable` | Disable plugin command at runtime |
| `GET` | `/api/v1/logs?limit=100&offset=0&level=` | Paginated, redacted log stream (`level`: `info` \| `warn` \| `error`) |
| `GET` | `/api/v1/metrics` | Incoming/outgoing message counts, active plugins, CPU %, RAM used/total MB |

### JSON Enum Conventions (Matching Kotlin `@SerialName`)

- `processState`: `running` | `stopped` | `starting` | `stopping` | `restarting` | `error` | `unknown`
- `whatsappState` / `state`: `linked` | `unlinked` | `pairing_required` | `reconnecting` | `not_available` | `error`
- `level`: `info` | `warn` | `error`

---

## 4. Real-Time WebSocket Events

**Endpoint:** `wss://<host>/api/v1/events`

Envelope schema:
```json
{
  "type": "bot.status | whatsapp.status | plugin.updated | log.entry | metrics.updated",
  "payload": "{...}",
  "timestamp": "2026-12-18T14:00:00Z"
}
```
The Android client (`CuyaraWebSocketClient.kt`) reconnects using exponential backoff (`1.5s → 3s → 6s → ... → 30s max`) and stops retrying automatically on HTTP `401` / `403` authentication rejection.

---

## 5. End-to-End Test Center Audit & Proposed Adapter Endpoints

Direct audit of upstream `itsmecuya/cuyara` confirms **none** of the management endpoints below are implemented yet.

| Capability | Endpoint | Upstream Status | Contract Status |
|------------|----------|-----------------|-----------------|
| Connection status & health | `GET /api/v1/health`, `GET /api/v1/bot/status` | Not implemented | Defined in v1 contract |
| QR / pairing | `GET /api/v1/whatsapp/status`, `GET /api/v1/whatsapp/qr`, `POST /api/v1/whatsapp/reconnect` | Not implemented | Defined in v1 contract |
| Lifecycle start/stop/restart | `POST /api/v1/bot/start`, `/stop`, `/restart` | Not implemented | Defined in v1 contract |
| Plugin management | `GET /api/v1/plugins`, `POST /api/v1/plugins/{id}/{enable\|disable}` | Not implemented | Defined in v1 contract |
| Logs & metrics | `GET /api/v1/logs`, `GET /api/v1/metrics` | Not implemented | Defined in v1 contract |
| Realtime events | `WS /api/v1/events` | Not implemented | Defined in v1 contract |
| **Command execution (missing)** | `POST /api/v1/commands/execute` | Not implemented | **PROPOSED — NOT IMPLEMENTED** |
| **Message delivery status (missing)** | `GET /api/v1/messages/{messageId}/status` | Not implemented | **PROPOSED — NOT IMPLEMENTED** |

### Proposed `POST /api/v1/commands/execute` (Adapter Spec Only)

Must enforce `Authorization: Bearer <API_TOKEN>`, explicit caller role (`owner` | `admin` | `user`), per-sender rate limiting, `messageId` idempotency/deduplication, and a hard denylist for dangerous shell/eval commands.

Request payload:
```json
{
  "rawInput": ".ping",
  "role": "user",
  "senderId": "<redacted-jid-hash>",
  "messageId": "msg-unique-id",
  "dryRun": true
}
```

Response payload must separate generation from real WhatsApp acknowledgment:
```json
{
  "messageId": "msg-unique-id",
  "outcome": "ok",
  "responseText": "*CUYARA Pong!*",
  "timings": {
    "messageReceivedAt": 0,
    "handlerStartedAt": 0,
    "handlerCompletedAt": 0,
    "responseSentAt": 0
  },
  "delivery": {
    "responseGenerated": true,
    "sentToBackend": true,
    "whatsappDeliveryConfirmed": false
  }
}
```

### Proposed `GET /api/v1/messages/{messageId}/status` (Adapter Spec Only)

Returns real Baileys/WhatsApp ack state (`pending` | `sent_to_server` | `delivered` | `read` | `failed`) so clients never confuse a simulated reply with a confirmed WhatsApp message.

### Architecture Invariant

`Android Manager → Secure REST/WebSocket API → CUYARA Bot Runtime → WhatsApp`

Never embed the Node.js bot runtime inside the APK, and never run load tests against live WhatsApp sockets.

