import { useRef, useState, useCallback, useEffect } from 'react';
import { getRTCConfig, chunkFile, formatBytes } from '../utils/fileUtils';

export function useWebRTC(socket, deviceId) {
  const [transfers, setTransfers] = useState([]);
  const peerConnections = useRef(new Map()); // transferId -> RTCPeerConnection
  const dataChannels = useRef(new Map());    // transferId -> RTCDataChannel

  const updateTransfer = useCallback((transferId, updates) => {
    setTransfers(prev =>
      prev.map(t => t.transferId === transferId ? { ...t, ...updates } : t)
    );
  }, []);

  const addTransfer = useCallback((transfer) => {
    setTransfers(prev => [transfer, ...prev]);
  }, []);

  // ── SENDER: Initiate transfer ─────────────────────────────────────────────
  const sendFile = useCallback(async (file, targetDeviceId) => {
    if (!socket || !deviceId) return;

    const transferId = `send_${Date.now()}`;
    const pc = new RTCPeerConnection(getRTCConfig());
    peerConnections.current.set(transferId, pc);

    addTransfer({
      transferId,
      direction: 'send',
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      targetDeviceId,
      status: 'connecting',
      progress: 0,
      bytesSent: 0,
      speed: 0,
      startTime: null,
    });

    // Create data channel
    const dc = pc.createDataChannel('fileTransfer', { ordered: true });
    dataChannels.current.set(transferId, dc);

    dc.onopen = async () => {
      updateTransfer(transferId, { status: 'transferring', startTime: Date.now() });
      await streamFile(file, dc, transferId);
    };

    dc.onerror = (e) => {
      console.error('DataChannel error', e);
      updateTransfer(transferId, { status: 'failed' });
    };

    // ICE candidates
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket.emit('ice_candidate', { targetDeviceId, candidate, transferId });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        updateTransfer(transferId, { status: 'failed' });
      }
    };

    // Create offer and signal
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.emit('webrtc_offer', {
      targetDeviceId,
      transferId,
      offer,
      transferMeta: { fileName: file.name, fileSize: file.size, fileType: file.type },
    });

    // Listen for answer (one-time)
    const answerHandler = ({ answer, transferId: tid }) => {
      if (tid !== transferId) return;
      pc.setRemoteDescription(new RTCSessionDescription(answer));
      socket.off('webrtc_answer', answerHandler);
    };
    socket.on('webrtc_answer', answerHandler);

    // ICE from remote
    const iceHandler = ({ candidate, transferId: tid }) => {
      if (tid !== transferId) return;
      pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    };
    socket.on('ice_candidate', iceHandler);

    return transferId;
  }, [socket, deviceId, addTransfer, updateTransfer]);

  // ── Stream file in chunks ─────────────────────────────────────────────────
  async function streamFile(file, dc, transferId) {
    const chunks = chunkFile(file);
    const meta = JSON.stringify({
      type: 'meta',
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      totalChunks: chunks.length,
    });
    dc.send(meta);

    let bytesSent = 0;
    const startTime = Date.now();

    for (let i = 0; i < chunks.length; i++) {
      // Backpressure: wait if buffer is full
      while (dc.bufferedAmount > 16 * 1024 * 1024) {
        await new Promise(r => setTimeout(r, 50));
      }

      const buf = await chunks[i].arrayBuffer();
      dc.send(buf);
      bytesSent += buf.byteLength;

      const elapsed = (Date.now() - startTime) / 1000;
      const speed = bytesSent / elapsed;
      const progress = Math.round((bytesSent / file.size) * 100);

      if (i % 10 === 0 || i === chunks.length - 1) {
        updateTransfer(transferId, { bytesSent, speed, progress });
      }
    }

    dc.send(JSON.stringify({ type: 'done' }));
    updateTransfer(transferId, { status: 'done', progress: 100, bytesSent: file.size });
  }

  // ── RECEIVER: Handle incoming offer ──────────────────────────────────────
  const handleIncomingOffer = useCallback(async ({ transferId, fromDeviceId, fromDeviceName, offer, transferMeta }) => {
    addTransfer({
      transferId,
      direction: 'receive',
      fileName: transferMeta.fileName,
      fileSize: transferMeta.fileSize,
      fileType: transferMeta.fileType,
      fromDeviceId,
      fromDeviceName,
      status: 'incoming',
      progress: 0,
      bytesReceived: 0,
      speed: 0,
      startTime: null,
    });
  }, [addTransfer]);

  const acceptTransfer = useCallback(async (transferId, fromDeviceId, offer, transferMeta, bufferedCandidates = []) => {
    const pc = new RTCPeerConnection(getRTCConfig());
    peerConnections.current.set(transferId, pc);

    let receivedChunks = [];
    let expectedChunks = 0;
    let fileMetadata = null;
    let startTime = null;
    let bytesReceived = 0;

    pc.ondatachannel = ({ channel }) => {
      dataChannels.current.set(transferId, channel);

      channel.onmessage = ({ data }) => {
        if (typeof data === 'string') {
          const msg = JSON.parse(data);
          if (msg.type === 'meta') {
            fileMetadata = msg;
            expectedChunks = msg.totalChunks;
            startTime = Date.now();
            updateTransfer(transferId, { status: 'transferring', startTime });
          } else if (msg.type === 'done') {
            // Reassemble
            const blob = new Blob(receivedChunks, { type: fileMetadata?.fileType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileMetadata?.fileName || 'file';
            a.click();
            URL.revokeObjectURL(url);
            updateTransfer(transferId, { status: 'done', progress: 100 });
          }
        } else {
          // Binary chunk
          receivedChunks.push(data);
          bytesReceived += data.byteLength;
          const elapsed = (Date.now() - startTime) / 1000;
          const speed = bytesReceived / elapsed;
          const total = fileMetadata?.fileSize || 1;
          const progress = Math.round((bytesReceived / total) * 100);

          if (receivedChunks.length % 10 === 0) {
            updateTransfer(transferId, { bytesReceived, speed, progress });
          }
        }
      };

      channel.onerror = () => updateTransfer(transferId, { status: 'failed' });
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socket.emit('ice_candidate', { targetDeviceId: fromDeviceId, candidate, transferId });
    };

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    socket.emit('webrtc_answer', { targetDeviceId: fromDeviceId, answer, transferId });

    // Apply any ICE candidates that arrived before we were ready
    for (const candidate of bufferedCandidates) {
      pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    }

    // ICE from remote (future candidates)
    const iceHandler = ({ candidate, transferId: tid }) => {
      if (tid !== transferId) return;
      pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    };
    socket.on('ice_candidate', iceHandler);

    updateTransfer(transferId, { status: 'connecting' });
  }, [socket, updateTransfer]);

  const declineTransfer = useCallback((transferId, fromDeviceId) => {
    socket.emit('transfer_declined', { targetDeviceId: fromDeviceId, transferId });
    setTransfers(prev => prev.filter(t => t.transferId !== transferId));
  }, [socket]);

  // Cleanup
  useEffect(() => {
    return () => {
      peerConnections.current.forEach(pc => pc.close());
    };
  }, []);

  return { transfers, sendFile, handleIncomingOffer, acceptTransfer, declineTransfer };
}
