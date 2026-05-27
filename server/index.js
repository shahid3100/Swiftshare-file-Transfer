const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const httpServer = createServer(app);

const JWT_SECRET = process.env.JWT_SECRET || 'swiftshare-dev-secret-change-in-prod';
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
app.use(express.json());

// ─── In-memory stores (replace with DB in production) ───────────────────────
const users = new Map();      // email -> { id, email, passwordHash, devices }
const devices = new Map();    // deviceId -> { userId, name, socketId, online }
const socketToDevice = new Map(); // socketId -> deviceId

// ─── Auth helpers ────────────────────────────────────────────────────────────
function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

function verifyToken(token) {
  try { return jwt.verify(token, JWT_SECRET); }
  catch { return null; }
}

// ─── REST: Register ──────────────────────────────────────────────────────────
app.post('/api/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  if (users.has(email)) return res.status(409).json({ error: 'Email already registered' });

  const passwordHash = await bcrypt.hash(password, 10);
  const userId = uuidv4();
  users.set(email, { id: userId, email, passwordHash, devices: [] });

  const token = signToken({ userId, email });
  res.json({ token, userId, email });
});

// ─── REST: Login ─────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const user = users.get(email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signToken({ userId: user.id, email });
  res.json({ token, userId: user.id, email });
});

// ─── REST: Health check ──────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ─── Socket.IO setup ─────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// Auth middleware for socket connections
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  const payload = verifyToken(token);
  if (!payload) return next(new Error('Unauthorized'));
  socket.userId = payload.userId;
  socket.userEmail = payload.email;
  next();
});

io.on('connection', (socket) => {
  console.log(`[+] Socket connected: ${socket.id} (user: ${socket.userEmail})`);

  // ── Register device ──────────────────────────────────────────────────────
  socket.on('register_device', ({ deviceName }) => {
    const deviceId = uuidv4();
    const device = {
      deviceId,
      userId: socket.userId,
      email: socket.userEmail,
      name: deviceName || 'Unknown Device',
      socketId: socket.id,
      online: true,
      connectedAt: new Date().toISOString(),
    };
    devices.set(deviceId, device);
    socketToDevice.set(socket.id, deviceId);

    socket.deviceId = deviceId;
    socket.join(`user:${socket.userId}`);

    socket.emit('device_registered', { deviceId, deviceName: device.name });

    // Notify all other devices of this user that a new device came online
    const myDevices = getUserDevices(socket.userId);
    io.to(`user:${socket.userId}`).emit('devices_updated', myDevices);
    console.log(`  Device registered: ${device.name} (${deviceId})`);
  });

  // ── Get online devices for this user ────────────────────────────────────
  socket.on('get_devices', () => {
    const myDevices = getUserDevices(socket.userId);
    socket.emit('devices_updated', myDevices);
  });

  // ── WebRTC Signaling: send offer ─────────────────────────────────────────
  socket.on('webrtc_offer', ({ targetDeviceId, transferId, offer, transferMeta }) => {
    const targetDevice = devices.get(targetDeviceId);
    if (!targetDevice || !targetDevice.online) {
      return socket.emit('error', { message: 'Target device offline' });
    }
    // Only allow transfer between same user's devices
    if (targetDevice.userId !== socket.userId) {
      return socket.emit('error', { message: 'Cannot send to other users\' devices' });
    }

    // Use the sender's transferId so both sides can match signaling messages
    const tid = transferId || uuidv4();
    io.to(targetDevice.socketId).emit('webrtc_offer', {
      transferId: tid,
      fromDeviceId: socket.deviceId,
      fromDeviceName: devices.get(socket.deviceId)?.name || 'Unknown',
      offer,
      transferMeta, // { fileName, fileSize, fileType }
    });

    socket.emit('transfer_initiated', { transferId: tid, targetDeviceId });
    console.log(`  Transfer offer: ${socket.deviceId} -> ${targetDeviceId} (${transferMeta?.fileName})`);
  });

  // ── WebRTC Signaling: send answer ────────────────────────────────────────
  socket.on('webrtc_answer', ({ targetDeviceId, answer, transferId }) => {
    const targetDevice = devices.get(targetDeviceId);
    if (!targetDevice) return;
    io.to(targetDevice.socketId).emit('webrtc_answer', { answer, transferId });
  });

  // ── WebRTC Signaling: ICE candidates ────────────────────────────────────
  socket.on('ice_candidate', ({ targetDeviceId, candidate, transferId }) => {
    const targetDevice = devices.get(targetDeviceId);
    if (!targetDevice) return;
    io.to(targetDevice.socketId).emit('ice_candidate', { candidate, transferId });
  });

  // ── Transfer declined ────────────────────────────────────────────────────
  socket.on('transfer_declined', ({ targetDeviceId, transferId }) => {
    const targetDevice = devices.get(targetDeviceId);
    if (!targetDevice) return;
    io.to(targetDevice.socketId).emit('transfer_declined', { transferId });
  });

  // ── Disconnect ───────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    const deviceId = socketToDevice.get(socket.id);
    if (deviceId) {
      const device = devices.get(deviceId);
      if (device) {
        device.online = false;
        device.socketId = null;
      }
      socketToDevice.delete(socket.id);
      // Notify user's other devices
      const myDevices = getUserDevices(socket.userId);
      io.to(`user:${socket.userId}`).emit('devices_updated', myDevices);
      console.log(`[-] Device disconnected: ${deviceId}`);
    }
  });
});

function getUserDevices(userId) {
  return [...devices.values()]
    .filter(d => d.userId === userId)
    .map(({ deviceId, name, online, connectedAt }) => ({ deviceId, name, online, connectedAt }));
}

httpServer.listen(PORT, () => {
  console.log(`\n🚀 SwiftShare signaling server running on port ${PORT}\n`);
});
