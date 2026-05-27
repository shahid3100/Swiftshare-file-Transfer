import { useEffect, useState, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getSocket, disconnectSocket } from '../utils/socket';
import { useWebRTC } from '../hooks/useWebRTC';
import DropZone from '../components/DropZone';
import TransferItem from '../components/TransferItem';

export default function Dashboard() {
  const { auth, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [deviceId, setDeviceId] = useState(null);
  const [deviceName] = useState(() => `${navigator.platform || 'PC'} — ${new Date().toLocaleTimeString()}`);
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [connected, setConnected] = useState(false);
  const pendingOffers = useRef(new Map()); // transferId -> offer data
  const pendingICE = useRef(new Map());    // transferId -> [candidates]

  const { transfers, sendFile, handleIncomingOffer, acceptTransfer, declineTransfer } = useWebRTC(socket, deviceId);

  // Connect socket on mount
  useEffect(() => {
    const sock = getSocket(auth.token);
    setSocket(sock);

    sock.on('connect', () => {
      setConnected(true);
      sock.emit('register_device', { deviceName });
    });

    sock.on('disconnect', () => setConnected(false));

    sock.on('device_registered', ({ deviceId: id }) => {
      setDeviceId(id);
      sock.emit('get_devices');
    });

    sock.on('devices_updated', (devs) => {
      setDevices(devs);
    });

    sock.on('webrtc_offer', (offerData) => {
      pendingOffers.current.set(offerData.transferId, offerData);
      pendingICE.current.set(offerData.transferId, []);
      handleIncomingOffer(offerData);
    });

    // Buffer ICE candidates for pending (not yet accepted) transfers
    sock.on('ice_candidate', ({ candidate, transferId }) => {
      const buf = pendingICE.current.get(transferId);
      if (buf) buf.push(candidate);
    });

    sock.on('transfer_declined', ({ transferId }) => {
      console.log('Transfer declined:', transferId);
    });

    return () => {
      sock.off('connect');
      sock.off('disconnect');
      sock.off('device_registered');
      sock.off('devices_updated');
      sock.off('webrtc_offer');
      sock.off('ice_candidate');
      sock.off('transfer_declined');
    };
  }, [auth.token]);

  const handleAccept = (transferId) => {
    const offerData = pendingOffers.current.get(transferId);
    if (!offerData) return;
    const bufferedCandidates = pendingICE.current.get(transferId) || [];
    acceptTransfer(transferId, offerData.fromDeviceId, offerData.offer, offerData.transferMeta, bufferedCandidates);
    pendingOffers.current.delete(transferId);
    pendingICE.current.delete(transferId);
  };

  const handleDecline = (transferId) => {
    const offerData = pendingOffers.current.get(transferId);
    if (offerData) declineTransfer(transferId, offerData.fromDeviceId);
    pendingOffers.current.delete(transferId);
  };

  const myDevices = devices.filter(d => d.deviceId !== deviceId);

  return (
    <div style={styles.page}>
      {/* Sidebar */}
      <aside style={styles.sidebar}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>⚡</span>
          <span style={styles.logoText}>SwiftShare</span>
        </div>

        <div style={styles.connectionStatus}>
          <div style={{ ...styles.dot, background: connected ? 'var(--success)' : 'var(--danger)' }} />
          <span style={styles.connectionText}>{connected ? 'Connected' : 'Disconnected'}</span>
        </div>

        <div style={styles.userCard}>
          <div style={styles.avatar}>{auth.email[0].toUpperCase()}</div>
          <div style={styles.userInfo}>
            <div style={styles.userEmail}>{auth.email}</div>
            <div style={styles.thisDevice}>This device: {deviceName.split(' — ')[0]}</div>
          </div>
        </div>

        <div style={styles.sideSection}>
          <div style={styles.sideSectionLabel}>Your devices</div>
          {myDevices.length === 0 && (
            <div style={styles.sideHint}>
              Sign in on another PC with <strong>{auth.email}</strong> to see it here
            </div>
          )}
          {myDevices.map(d => (
            <div key={d.deviceId} style={styles.sideDevice}>
              <div style={{ ...styles.sideDot, background: d.online ? 'var(--success)' : 'var(--text3)' }} />
              <div style={styles.sideDeviceName}>{d.name}</div>
            </div>
          ))}
        </div>

        <button onClick={logout} style={styles.logoutBtn}>Sign out</button>
      </aside>

      {/* Main */}
      <main style={styles.main}>
        <div style={styles.topBar}>
          <h1 style={styles.pageTitle}>Send files</h1>
          <div style={styles.deviceIdBadge}>Device ID: {deviceId ? deviceId.slice(0, 8) + '…' : '—'}</div>
        </div>

        <div style={styles.content}>
          {/* Left: send */}
          <div style={styles.sendPanel}>
            <DropZone
              onFiles={sendFile}
              devices={myDevices}
              selectedDevice={selectedDevice}
              onSelectDevice={setSelectedDevice}
            />
          </div>

          {/* Right: transfers */}
          <div style={styles.transferPanel}>
            <div style={styles.transfersHeader}>
              <span style={styles.transfersTitle}>Transfers</span>
              {transfers.length > 0 && (
                <span style={styles.transferCount}>{transfers.length}</span>
              )}
            </div>

            {transfers.length === 0 ? (
              <div style={styles.emptyState}>
                <div style={styles.emptyIcon}>📡</div>
                <div style={styles.emptyText}>No transfers yet</div>
                <div style={styles.emptySub}>Drop a file on the left to start a transfer</div>
              </div>
            ) : (
              <div style={styles.transferList}>
                {transfers.map(t => (
                  <TransferItem
                    key={t.transferId}
                    transfer={t}
                    onAccept={handleAccept}
                    onDecline={handleDecline}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

const styles = {
  page: { display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' },
  sidebar: {
    width: '260px', flexShrink: 0,
    background: 'var(--bg2)',
    borderRight: '1px solid var(--border)',
    display: 'flex', flexDirection: 'column',
    padding: '24px 16px', gap: '16px', overflowY: 'auto',
  },
  logo: { display: 'flex', alignItems: 'center', gap: '10px', paddingLeft: '4px' },
  logoIcon: { fontSize: '20px' },
  logoText: { fontSize: '18px', fontWeight: 700, color: 'var(--text)' },
  connectionStatus: { display: 'flex', alignItems: 'center', gap: '6px' },
  dot: { width: '7px', height: '7px', borderRadius: '50%' },
  connectionText: { fontSize: '12px', color: 'var(--text2)' },
  userCard: {
    display: 'flex', alignItems: 'center', gap: '10px',
    padding: '12px', background: 'var(--bg3)',
    borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
  },
  avatar: {
    width: '34px', height: '34px', borderRadius: '50%',
    background: 'var(--accent-glow)', border: '1px solid var(--accent)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '14px', fontWeight: 700, color: 'var(--accent2)', flexShrink: 0,
  },
  userInfo: { minWidth: 0 },
  userEmail: { fontSize: '12px', fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  thisDevice: { fontSize: '11px', color: 'var(--text3)', marginTop: '2px' },
  sideSection: { flex: 1 },
  sideSectionLabel: { fontSize: '11px', fontWeight: 500, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px', paddingLeft: '4px' },
  sideHint: { fontSize: '12px', color: 'var(--text3)', lineHeight: 1.5, padding: '10px', background: 'var(--bg3)', borderRadius: '8px', border: '1px dashed var(--border)' },
  sideDevice: { display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 4px' },
  sideDot: { width: '6px', height: '6px', borderRadius: '50%', flexShrink: 0 },
  sideDeviceName: { fontSize: '13px', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  logoutBtn: { padding: '10px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--border)', color: 'var(--text2)', fontSize: '13px', cursor: 'pointer', marginTop: 'auto' },
  main: { flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  topBar: { padding: '24px 28px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  pageTitle: { fontSize: '22px', fontWeight: 700, color: 'var(--text)' },
  deviceIdBadge: { fontSize: '11px', color: 'var(--text3)', padding: '4px 10px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: '20px' },
  content: {
    flex: 1, overflow: 'hidden',
    display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px',
    padding: '20px 28px 28px',
  },
  sendPanel: { overflow: 'auto' },
  transferPanel: { display: 'flex', flexDirection: 'column', gap: '12px', overflow: 'hidden' },
  transfersHeader: { display: 'flex', alignItems: 'center', gap: '8px' },
  transfersTitle: { fontSize: '14px', fontWeight: 600, color: 'var(--text)' },
  transferCount: { fontSize: '11px', padding: '2px 8px', background: 'var(--accent-glow)', border: '1px solid var(--accent)', borderRadius: '20px', color: 'var(--accent2)', fontWeight: 600 },
  emptyState: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '40px' },
  emptyIcon: { fontSize: '36px' },
  emptyText: { fontSize: '15px', fontWeight: 500, color: 'var(--text)' },
  emptySub: { fontSize: '13px', color: 'var(--text2)', textAlign: 'center' },
  transferList: { display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', paddingRight: '4px' },
};
