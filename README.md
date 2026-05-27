# ⚡ SwiftShare — Fast P2P File Transfer

Transfer files between your PCs wirelessly over the internet. Files go directly
between computers (WebRTC P2P) — no file upload to any server.

## Features
- ⚡ **Direct P2P transfer** — uses WebRTC DataChannels (same tech as video calls)
- 🔒 **Encrypted** — DTLS encryption built into WebRTC
- 📊 **Live progress** — speed, ETA, percentage, bytes transferred
- 🖼️ **Any file type** — photos, videos, documents, zip files, anything
- 📱 **Works in browser** — no app install needed
- 🌐 **Over internet** — sign in from any network

---

## Quick Start (Local Dev)

### 1. Start the signaling server
```bash
cd server
npm install
node index.js
# Server running on http://localhost:3001
```

### 2. Start the React frontend
```bash
cd client
npm install
npm run dev
# App running on http://localhost:3000
```

### 3. Use it
1. Open http://localhost:3000 in **two browser windows** (or two PCs)
2. Register an account (same account on both)
3. Both devices appear in the sidebar
4. Drag a file on PC A → select PC B → Send
5. PC B sees an incoming request → Accept → file downloads

---

## Docker (Production)

```bash
# Build and run everything
docker-compose up --build

# App on http://localhost:3000
# Server on http://localhost:3001
```

---

## Architecture

```
PC A (Browser)                    PC B (Browser)
      |                                 |
      |--- WebRTC SDP offer ----------->|
      |<-- WebRTC SDP answer -----------|
      |--- ICE candidates <------------>|
      |                                 |
      |========= DIRECT P2P ============|
      |   (files stream here, fast!)    |
      |=================================|
             ^           ^
             |  signals  |
      Signaling Server (Node.js + Socket.IO)
      - Auth (JWT)
      - Device discovery
      - WebRTC handshake relay
      - Never sees file data
```

### Tech Stack
| Layer | Technology |
|---|---|
| P2P Transport | WebRTC DataChannel |
| NAT Traversal | STUN (Google + Cloudflare) |
| Signaling | Socket.IO over WebSocket |
| Backend | Node.js + Express |
| Auth | JWT tokens + bcrypt |
| Frontend | React + Vite |
| Deployment | Docker + Nginx |

---

## File Structure

```
swiftshare/
├── server/
│   ├── index.js          # Signaling server (auth, socket, WebRTC relay)
│   ├── package.json
│   └── Dockerfile
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── pages/
│   │   │   ├── AuthPage.jsx     # Login / register
│   │   │   └── Dashboard.jsx    # Main app
│   │   ├── components/
│   │   │   ├── DropZone.jsx     # File picker + device selector
│   │   │   └── TransferItem.jsx # Progress card
│   │   ├── hooks/
│   │   │   ├── useAuth.jsx      # Auth context
│   │   │   └── useWebRTC.js     # P2P transfer engine
│   │   └── utils/
│   │       ├── socket.js        # Socket.IO singleton
│   │       └── fileUtils.js     # Chunking, formatting
│   ├── vite.config.js
│   └── Dockerfile
└── docker-compose.yml
```

---

## Production Deployment

### Deploy server (e.g. Railway / Render / DigitalOcean)
```bash
# Set environment variables:
JWT_SECRET=your-long-random-secret-here
PORT=3001
```

### Update client env
```bash
# client/.env.production
VITE_SERVER_URL=https://your-server-domain.com
```

### Add TURN server (for strict firewalls)
Install [coturn](https://github.com/coturn/coturn) on your server and add to `fileUtils.js`:
```js
export function getRTCConfig() {
  return {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      {
        urls: 'turn:your-server.com:3478',
        username: 'user',
        credential: 'pass'
      }
    ]
  };
}
```

---

## Roadmap / Next Features
- [ ] Multiple file transfer queue
- [ ] Folder send (zip on the fly)
- [ ] Transfer history with previews
- [ ] Image thumbnail preview before sending
- [ ] Cancel mid-transfer
- [ ] Mobile PWA support
- [ ] QR code device pairing
- [ ] Electron desktop app wrapper
