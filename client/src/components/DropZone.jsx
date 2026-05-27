import { useState, useRef } from 'react';
import { formatBytes, getFileIcon } from '../utils/fileUtils';

export default function DropZone({ onFiles, devices, selectedDevice, onSelectDevice }) {
  const [dragging, setDragging] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const inputRef = useRef();

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const files = [...e.dataTransfer.files];
    if (files.length) setPendingFiles(files);
  };

  const handlePick = (e) => {
    const files = [...e.target.files];
    if (files.length) setPendingFiles(files);
  };

  const handleSend = () => {
    if (!selectedDevice || pendingFiles.length === 0) return;
    pendingFiles.forEach(f => onFiles(f, selectedDevice));
    setPendingFiles([]);
  };

  const onlineDevices = devices.filter(d => d.online);

  return (
    <div style={styles.wrap}>
      {/* Device selector */}
      <div style={styles.section}>
        <div style={styles.sectionLabel}>Send to device</div>
        <div style={styles.deviceList}>
          {onlineDevices.length === 0 && (
            <div style={styles.noDevices}>No other devices online. Open SwiftShare on another PC with the same account.</div>
          )}
          {onlineDevices.map(d => (
            <button
              key={d.deviceId}
              onClick={() => onSelectDevice(d.deviceId)}
              style={{ ...styles.deviceBtn, ...(selectedDevice === d.deviceId ? styles.deviceBtnActive : {}) }}
            >
              <span style={styles.deviceIcon}>🖥️</span>
              <div>
                <div style={styles.deviceName}>{d.name}</div>
                <div style={styles.deviceOnline}>● Online</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Drop zone */}
      <div
        style={{ ...styles.dropzone, ...(dragging ? styles.dropzoneActive : {}) }}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => pendingFiles.length === 0 && inputRef.current.click()}
      >
        <input ref={inputRef} type="file" multiple onChange={handlePick} style={{ display: 'none' }} />
        {pendingFiles.length === 0 ? (
          <>
            <div style={styles.dropIcon}>📂</div>
            <div style={styles.dropTitle}>Drop files here</div>
            <div style={styles.dropSub}>or click to browse · Photos, videos, any file</div>
          </>
        ) : (
          <div style={styles.fileList}>
            {pendingFiles.map((f, i) => (
              <div key={i} style={styles.fileChip}>
                <span>{getFileIcon(f.type)}</span>
                <span style={styles.fileName}>{f.name}</span>
                <span style={styles.fileSize}>{formatBytes(f.size)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Send button */}
      {pendingFiles.length > 0 && (
        <div style={styles.sendRow}>
          <button onClick={() => setPendingFiles([])} style={styles.clearBtn}>Clear</button>
          <button
            onClick={handleSend}
            disabled={!selectedDevice}
            style={{ ...styles.sendBtn, ...(selectedDevice ? {} : styles.sendBtnDisabled) }}
          >
            ⚡ Send {pendingFiles.length > 1 ? `${pendingFiles.length} files` : pendingFiles[0]?.name}
          </button>
        </div>
      )}
    </div>
  );
}

const styles = {
  wrap: { display: 'flex', flexDirection: 'column', gap: '16px' },
  section: {},
  sectionLabel: { fontSize: '12px', fontWeight: 500, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' },
  deviceList: { display: 'flex', flexDirection: 'column', gap: '6px' },
  noDevices: { fontSize: '13px', color: 'var(--text2)', padding: '12px 16px', background: 'var(--bg3)', borderRadius: '10px', border: '1px dashed var(--border)' },
  deviceBtn: {
    display: 'flex', alignItems: 'center', gap: '12px',
    padding: '10px 14px', borderRadius: '10px',
    background: 'var(--bg3)', border: '1px solid var(--border)',
    color: 'var(--text)', cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
  },
  deviceBtnActive: { background: 'var(--accent-glow)', border: '1px solid var(--accent)' },
  deviceIcon: { fontSize: '20px' },
  deviceName: { fontSize: '14px', fontWeight: 500 },
  deviceOnline: { fontSize: '11px', color: 'var(--success)', marginTop: '1px' },
  dropzone: {
    border: '2px dashed var(--border2)',
    borderRadius: 'var(--radius)',
    padding: '40px 24px',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    gap: '8px', cursor: 'pointer', transition: 'all 0.2s', minHeight: '180px',
    background: 'var(--bg3)',
  },
  dropzoneActive: { borderColor: 'var(--accent)', background: 'var(--accent-glow)' },
  dropIcon: { fontSize: '40px' },
  dropTitle: { fontSize: '16px', fontWeight: 600, color: 'var(--text)' },
  dropSub: { fontSize: '13px', color: 'var(--text2)' },
  fileList: { display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' },
  fileChip: { display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', background: 'var(--bg2)', borderRadius: '8px', border: '1px solid var(--border)' },
  fileName: { fontSize: '13px', fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  fileSize: { fontSize: '12px', color: 'var(--text2)', flexShrink: 0 },
  sendRow: { display: 'flex', gap: '8px' },
  clearBtn: { padding: '11px 16px', borderRadius: '10px', background: 'transparent', border: '1px solid var(--border2)', color: 'var(--text2)', fontSize: '14px', cursor: 'pointer' },
  sendBtn: { flex: 1, padding: '11px', borderRadius: '10px', background: 'var(--accent)', border: 'none', color: '#fff', fontSize: '14px', fontWeight: 700, cursor: 'pointer' },
  sendBtnDisabled: { opacity: 0.4, cursor: 'not-allowed' },
};
