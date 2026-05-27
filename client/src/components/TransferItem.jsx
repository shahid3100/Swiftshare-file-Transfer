import { formatBytes, formatSpeed, formatETA, getFileIcon } from '../utils/fileUtils';

const STATUS_COLOR = {
  incoming: 'var(--accent)',
  connecting: 'var(--warning)',
  transferring: 'var(--accent)',
  done: 'var(--success)',
  failed: 'var(--danger)',
};

const STATUS_LABEL = {
  incoming: 'Incoming request',
  connecting: 'Connecting…',
  transferring: 'Transferring',
  done: 'Complete',
  failed: 'Failed',
};

export default function TransferItem({ transfer, onAccept, onDecline }) {
  const {
    transferId, direction, fileName, fileSize, fileType,
    status, progress, bytesSent, bytesReceived, speed,
    startTime, fromDeviceName, targetDeviceId,
  } = transfer;

  const bytes = direction === 'send' ? bytesSent : bytesReceived;
  const eta = speed > 0 ? (fileSize - bytes) / speed : Infinity;
  const statusColor = STATUS_COLOR[status] || 'var(--text2)';

  return (
    <div style={styles.item}>
      <div style={styles.header}>
        <div style={styles.fileInfo}>
          <span style={styles.icon}>{getFileIcon(fileType)}</span>
          <div style={styles.nameBlock}>
            <div style={styles.name}>{fileName}</div>
            <div style={styles.meta}>
              {formatBytes(fileSize)}
              {fromDeviceName && <> · from <strong>{fromDeviceName}</strong></>}
              {direction === 'send' && targetDeviceId && <> · sending</>}
            </div>
          </div>
        </div>
        <div style={{ ...styles.statusBadge, color: statusColor, borderColor: statusColor + '44' }}>
          {STATUS_LABEL[status] || status}
        </div>
      </div>

      {/* Incoming: accept/decline */}
      {status === 'incoming' && (
        <div style={styles.actions}>
          <button onClick={() => onDecline(transferId)} style={styles.btnDecline}>Decline</button>
          <button onClick={() => onAccept(transferId)} style={styles.btnAccept}>Accept & Download</button>
        </div>
      )}

      {/* Progress bar */}
      {(status === 'connecting' || status === 'transferring' || status === 'done') && (
        <div style={styles.progressBlock}>
          <div style={styles.progressBar}>
            <div style={{ ...styles.progressFill, width: `${progress}%`, background: status === 'done' ? 'var(--success)' : 'var(--accent)' }} />
          </div>
          <div style={styles.progressStats}>
            <span>{progress}%</span>
            {status === 'transferring' && (
              <>
                <span>{formatBytes(bytes)} / {formatBytes(fileSize)}</span>
                <span>{formatSpeed(speed)}</span>
                <span>ETA {formatETA(eta)}</span>
              </>
            )}
            {status === 'done' && <span style={{ color: 'var(--success)' }}>✓ Saved to downloads</span>}
          </div>
        </div>
      )}

      {status === 'failed' && (
        <div style={styles.errorMsg}>Connection failed. Try again.</div>
      )}
    </div>
  );
}

const styles = {
  item: {
    background: 'var(--bg2)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius)',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' },
  fileInfo: { display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 },
  icon: { fontSize: '24px', flexShrink: 0 },
  nameBlock: { minWidth: 0 },
  name: { fontSize: '14px', fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  meta: { fontSize: '12px', color: 'var(--text2)', marginTop: '2px' },
  statusBadge: { fontSize: '11px', fontWeight: 500, padding: '3px 10px', borderRadius: '20px', border: '1px solid', flexShrink: 0, whiteSpace: 'nowrap' },
  actions: { display: 'flex', gap: '8px' },
  btnDecline: { flex: 1, padding: '8px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--border2)', color: 'var(--text2)', fontSize: '13px', cursor: 'pointer' },
  btnAccept: { flex: 2, padding: '8px', borderRadius: '8px', background: 'var(--accent)', border: 'none', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' },
  progressBlock: { display: 'flex', flexDirection: 'column', gap: '6px' },
  progressBar: { height: '6px', background: 'var(--bg3)', borderRadius: '3px', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: '3px', transition: 'width 0.3s ease' },
  progressStats: { display: 'flex', gap: '12px', fontSize: '12px', color: 'var(--text2)', flexWrap: 'wrap' },
  errorMsg: { fontSize: '13px', color: 'var(--danger)' },
};
