/**
 * Real WebRTC mesh voice chat engine + Telegram Group Voice Room API client.
 *
 * Uses Express + WebSocket signaling (/ws/voice) on the same origin for real
 * peer-to-peer audio discussions across players in the same active room code.
 * Also supports Cloudflare Calls SFU via the VoiceSignalAdapter interface.
 */

export type VoiceConnectionState = 'idle' | 'connecting' | 'connected' | 'listen_only' | 'error';

export interface VoicePeerSnapshot {
  peerId: string;
  name: string;
  avatar: string;
  muted: boolean;
  speaking: boolean;
  handRaised: boolean;
}

export interface VoiceReactionEvent {
  fromPeerId: string;
  name: string;
  emoji: string;
}

export interface TelegramGroupAssignment {
  roomCode: string;
  source: 'bot_pool' | 'custom_link';
  chatId?: string;
  title: string;
  inviteLink: string;
  voiceChatUrl: string;
  assignedAt: string;
  expiresAt?: string;
}

export interface TelegramGroupPoolStatus {
  roomCode: string;
  configured: boolean;
  poolSize: number;
  availableCount: number;
  assignment: TelegramGroupAssignment | null;
}

export interface CloudflareVoiceSession {
  roomCode: string;
  sessionId: string;
  iceServers: RTCIceServer[];
  trackEndpoint: string;
}

export interface VoiceSignalAdapter {
  createSession(roomCode: string, playerId: string): Promise<CloudflareVoiceSession>;
  publishLocalTrack(sessionId: string, sdpOffer: string): Promise<{ sdpAnswer: string }>;
  closeSession(sessionId: string): Promise<void>;
}

// ---------------- Telegram Group Voice API ----------------

export async function fetchRoomTelegramGroup(roomCode: string): Promise<TelegramGroupPoolStatus> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/telegram-group`);
  if (!res.ok) {
    throw new Error('خطا در دریافت وضعیت گروه تلگرام.');
  }
  return (await res.json()) as TelegramGroupPoolStatus;
}

export async function allocateRoomTelegramGroup(
  roomCode: string,
  memberLimit = 12,
): Promise<{
  ok: boolean;
  configured: boolean;
  assignment?: TelegramGroupAssignment;
  error?: string;
}> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/telegram-group`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memberLimit }),
  });
  const data = (await res.json()) as {
    configured?: boolean;
    assignment?: TelegramGroupAssignment;
    error?: string;
  };
  if (!res.ok) {
    return {
      ok: false,
      configured: Boolean(data.configured),
      error: data.error || 'تخصیص گروه صوتی تلگرام ناموفق بود.',
    };
  }
  return { ok: true, configured: true, assignment: data.assignment };
}

export async function attachCustomTelegramGroup(
  roomCode: string,
  inviteLink: string,
  title?: string,
): Promise<{ ok: boolean; assignment?: TelegramGroupAssignment; error?: string }> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/telegram-group/custom`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteLink, title }),
  });
  const data = (await res.json()) as { assignment?: TelegramGroupAssignment; error?: string };
  if (!res.ok) {
    return { ok: false, error: data.error || 'لینک گروه نامعتبر است.' };
  }
  return { ok: true, assignment: data.assignment };
}

export async function releaseRoomTelegramGroup(roomCode: string): Promise<void> {
  await fetch(`/api/rooms/${encodeURIComponent(roomCode)}/telegram-group/release`, {
    method: 'POST',
  });
}

// ---------------- WebRTC Mesh Voice Room Client ----------------

interface VoiceRoomCallbacks {
  onStatus: (status: VoiceConnectionState, info?: string) => void;
  onPeersChange: (peers: VoicePeerSnapshot[]) => void;
  onLocalAudio: (level: number, speaking: boolean) => void;
  onReaction: (event: VoiceReactionEvent) => void;
  onTelegramGroupUpdated: (assignment: TelegramGroupAssignment | null) => void;
}

interface RemotePeerEntry {
  snapshot: VoicePeerSnapshot;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement | null;
  pendingCandidates: RTCIceCandidateInit[];
  analyserCtx: AudioContext | null;
  analyserTimer: number | null;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export class WebRtcVoiceRoomClient {
  private readonly roomCode: string;
  private readonly selfPeerId: string;
  private readonly selfName: string;
  private readonly selfAvatar: string;
  private readonly callbacks: VoiceRoomCallbacks;

  private ws: WebSocket | null = null;
  private localStream: MediaStream | null = null;
  private localAudioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localMeterRaf: number | null = null;
  private localDataArray: Uint8Array<ArrayBuffer> | null = null;
  private iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS;
  private remotePeers = new Map<string, RemotePeerEntry>();

  private muted = false;
  private deafened = false;
  private handRaised = false;
  private lastSpeakingSent = false;
  private lastSpeakingSentAt = 0;
  private disposed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private hasMicTrack = false;

  constructor(params: {
    roomCode: string;
    peerId: string;
    name: string;
    avatar: string;
    muted?: boolean;
    deafened?: boolean;
    handRaised?: boolean;
    callbacks: VoiceRoomCallbacks;
  }) {
    this.roomCode = params.roomCode.toUpperCase();
    this.selfPeerId = params.peerId;
    this.selfName = params.name;
    this.selfAvatar = params.avatar;
    this.muted = Boolean(params.muted);
    this.deafened = Boolean(params.deafened);
    this.handRaised = Boolean(params.handRaised);
    this.callbacks = params.callbacks;
  }

  public async connect(): Promise<void> {
    if (this.disposed) return;
    this.callbacks.onStatus('connecting');

    // Fetch ICE server config from backend (falls back to public STUN if offline)
    try {
      const res = await fetch('/api/voice/config');
      if (res.ok) {
        const cfg = (await res.json()) as { iceServers?: RTCIceServer[] };
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          this.iceServers = cfg.iceServers;
        }
      }
    } catch {
      this.iceServers = DEFAULT_ICE_SERVERS;
    }

    // Attempt to capture local microphone stream (falls back cleanly to listen-only)
    this.hasMicTrack = await this.initMicrophone();
    if (this.disposed) return;

    this.openWebSocket();
  }

  private async initMicrophone(): Promise<boolean> {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      return false;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !this.muted;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.localAudioCtx = new AudioCtx();
      const source = this.localAudioCtx.createMediaStreamSource(this.localStream);
      this.localAnalyser = this.localAudioCtx.createAnalyser();
      this.localAnalyser.fftSize = 256;
      source.connect(this.localAnalyser);
      this.localDataArray = new Uint8Array(new ArrayBuffer(this.localAnalyser.frequencyBinCount));

      const poll = () => {
        if (this.disposed || !this.localAnalyser || !this.localDataArray) return;
        if (this.muted) {
          this.callbacks.onLocalAudio(0, false);
          this.emitSpeakingState(false);
        } else {
          this.localAnalyser.getByteFrequencyData(this.localDataArray);
          let sum = 0;
          for (let i = 0; i < this.localDataArray.length; i += 1) {
            sum += this.localDataArray[i];
          }
          const level = Math.min(1, sum / this.localDataArray.length / 160);
          const speaking = level > 0.12;
          this.callbacks.onLocalAudio(level, speaking);
          this.emitSpeakingState(speaking);
        }
        this.localMeterRaf = window.requestAnimationFrame(poll);
      };
      this.localMeterRaf = window.requestAnimationFrame(poll);
      return true;
    } catch {
      return false;
    }
  }

  private openWebSocket(): void {
    if (this.disposed || typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/voice`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.reconnectAttempts = 0;
        this.sendSignal({
          type: 'voice:join',
          roomCode: this.roomCode,
          peerId: this.selfPeerId,
          name: this.selfName,
          avatar: this.selfAvatar,
          muted: this.muted || !this.hasMicTrack,
          handRaised: this.handRaised,
        });
      };

      ws.onmessage = (event) => {
        void this.handleSignalMessage(String(event.data));
      };

      ws.onclose = () => {
        if (this.disposed) return;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Error is followed by close; reconnect handles recovery cleanly
      };
    } catch {
      this.callbacks.onStatus('error', 'امکان اتصال به سرور صوتی وجود ندارد.');
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectAttempts >= 4) {
      this.callbacks.onStatus('error', 'اتصال به اتاق صوتی قطع شد.');
      return;
    }
    const delay = Math.min(5000, 800 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.callbacks.onStatus('connecting', 'در حال اتصال مجدد...');
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.disposed) this.openWebSocket();
    }, delay);
  }

  private sendSignal(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private emitSpeakingState(speaking: boolean): void {
    const now = Date.now();
    if (speaking === this.lastSpeakingSent) return;
    if (now - this.lastSpeakingSentAt < 180) return;
    this.lastSpeakingSent = speaking;
    this.lastSpeakingSentAt = now;
    this.sendSignal({ type: 'voice:state', speaking });
  }

  private async handleSignalMessage(raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'voice:joined') {
      this.callbacks.onStatus(this.hasMicTrack ? 'connected' : 'listen_only');
      if (msg.telegramGroup !== undefined) {
        this.callbacks.onTelegramGroupUpdated(
          (msg.telegramGroup as TelegramGroupAssignment | null) ?? null,
        );
      }
      const peers = Array.isArray(msg.peers) ? (msg.peers as VoicePeerSnapshot[]) : [];
      for (const peer of peers) {
        if (!this.remotePeers.has(peer.peerId)) {
          await this.createPeerConnection(peer, this.selfPeerId < peer.peerId);
        }
      }
      this.emitPeers();
      return;
    }

    if (type === 'voice:peer-joined') {
      const peer = msg.peer as VoicePeerSnapshot | undefined;
      if (!peer || peer.peerId === this.selfPeerId) return;
      if (!this.remotePeers.has(peer.peerId)) {
        await this.createPeerConnection(peer, this.selfPeerId < peer.peerId);
        this.emitPeers();
      }
      return;
    }

    if (type === 'voice:peer-left') {
      const peerId = String(msg.peerId || '');
      this.closeRemotePeer(peerId);
      this.emitPeers();
      return;
    }

    if (type === 'voice:peer-state') {
      const peer = msg.peer as VoicePeerSnapshot | undefined;
      if (!peer) return;
      const entry = this.remotePeers.get(peer.peerId);
      if (entry) {
        entry.snapshot = { ...entry.snapshot, ...peer };
        this.emitPeers();
      }
      return;
    }

    if (type === 'voice:reaction') {
      this.callbacks.onReaction({
        fromPeerId: String(msg.fromPeerId || ''),
        name: String(msg.name || ''),
        emoji: String(msg.emoji || ''),
      });
      return;
    }

    if (type === 'telegram:group-updated') {
      this.callbacks.onTelegramGroupUpdated(
        (msg.assignment as TelegramGroupAssignment | null) ?? null,
      );
      return;
    }

    if (type === 'voice:offer') {
      const fromPeerId = String(msg.fromPeerId || '');
      const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
      if (!fromPeerId || !sdp) return;
      let entry = this.remotePeers.get(fromPeerId);
      if (!entry) {
        entry = await this.createPeerConnection(
          { peerId: fromPeerId, name: 'مأمور', avatar: '', muted: false, speaking: false, handRaised: false },
          false,
        );
      }
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await this.flushCandidates(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        this.sendSignal({
          type: 'voice:answer',
          toPeerId: fromPeerId,
          sdp: entry.pc.localDescription,
        });
      } catch {
        // Ignore stale offer race
      }
      return;
    }

    if (type === 'voice:answer') {
      const fromPeerId = String(msg.fromPeerId || '');
      const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
      const entry = this.remotePeers.get(fromPeerId);
      if (!entry || !sdp) return;
      try {
        if (entry.pc.signalingState === 'have-local-offer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await this.flushCandidates(entry);
        }
      } catch {
        // Ignore duplicate answer
      }
      return;
    }

    if (type === 'voice:ice-candidate') {
      const fromPeerId = String(msg.fromPeerId || '');
      const candidate = msg.candidate as RTCIceCandidateInit | undefined;
      const entry = this.remotePeers.get(fromPeerId);
      if (!entry || !candidate) return;
      if (entry.pc.remoteDescription) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore invalid candidate
        }
      } else {
        entry.pendingCandidates.push(candidate);
      }
      return;
    }

    if (type === 'voice:error') {
      this.callbacks.onStatus('error', String(msg.message || 'خطا در اتاق صوتی'));
    }
  }

  private async createPeerConnection(
    snapshot: VoicePeerSnapshot,
    shouldOffer: boolean,
  ): Promise<RemotePeerEntry> {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    const entry: RemotePeerEntry = {
      snapshot,
      pc,
      audioEl: null,
      pendingCandidates: [],
      analyserCtx: null,
      analyserTimer: null,
    };
    this.remotePeers.set(snapshot.peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      // Listen-only peer: add receive-only audio transceiver
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignal({
          type: 'voice:ice-candidate',
          toPeerId: snapshot.peerId,
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (event) => {
      const remoteStream = event.streams[0];
      if (!remoteStream) return;
      this.attachRemoteAudio(entry, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (this.remotePeers.get(snapshot.peerId) === entry) {
          this.closeRemotePeer(snapshot.peerId);
          this.emitPeers();
        }
      }
    };

    if (shouldOffer) {
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        this.sendSignal({
          type: 'voice:offer',
          toPeerId: snapshot.peerId,
          sdp: pc.localDescription,
        });
      } catch {
        // Ignore offer failure during teardown
      }
    }

    return entry;
  }

  private attachRemoteAudio(entry: RemotePeerEntry, stream: MediaStream): void {
    if (typeof document === 'undefined') return;
    if (!entry.audioEl) {
      const el = document.createElement('audio');
      el.autoplay = true;
      el.setAttribute('playsinline', 'true');
      el.style.display = 'none';
      document.body.appendChild(el);
      entry.audioEl = el;
    }
    entry.audioEl.srcObject = stream;
    entry.audioEl.muted = this.deafened;
    entry.audioEl.play().catch(() => undefined);

    // Real remote speaking level detection
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      entry.analyserCtx = ctx;
      entry.analyserTimer = window.setInterval(() => {
        if (this.disposed) return;
        analyser.getByteFrequencyData(bins);
        let sum = 0;
        for (let i = 0; i < bins.length; i += 1) sum += bins[i];
        const speaking = !this.deafened && !entry.snapshot.muted && sum / bins.length > 18;
        if (entry.snapshot.speaking !== speaking) {
          entry.snapshot.speaking = speaking;
          this.emitPeers();
        }
      }, 180);
    } catch {
      // Speaking rings still work via signaling state updates
    }
  }

  private async flushCandidates(entry: RemotePeerEntry): Promise<void> {
    while (entry.pendingCandidates.length > 0) {
      const cand = entry.pendingCandidates.shift();
      if (!cand) continue;
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private closeRemotePeer(peerId: string): void {
    const entry = this.remotePeers.get(peerId);
    if (!entry) return;
    this.remotePeers.delete(peerId);
    if (entry.analyserTimer !== null) window.clearInterval(entry.analyserTimer);
    if (entry.analyserCtx) entry.analyserCtx.close().catch(() => undefined);
    if (entry.audioEl) {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    }
    try {
      entry.pc.close();
    } catch {
      // ignore
    }
  }

  private emitPeers(): void {
    this.callbacks.onPeersChange(
      Array.from(this.remotePeers.values()).map((entry) => ({ ...entry.snapshot })),
    );
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
    if (muted) {
      this.callbacks.onLocalAudio(0, false);
      this.lastSpeakingSent = false;
    }
    this.sendSignal({ type: 'voice:state', muted: muted || !this.hasMicTrack, speaking: false });
  }

  public setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    for (const entry of this.remotePeers.values()) {
      if (entry.audioEl) {
        entry.audioEl.muted = deafened;
      }
    }
  }

  public setHandRaised(handRaised: boolean): void {
    this.handRaised = handRaised;
    this.sendSignal({ type: 'voice:state', handRaised });
  }

  public sendReaction(emoji: string): void {
    this.sendSignal({ type: 'voice:reaction', emoji });
  }

  public disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.localMeterRaf !== null) {
      window.cancelAnimationFrame(this.localMeterRaf);
      this.localMeterRaf = null;
    }
    this.sendSignal({ type: 'voice:leave' });
    if (this.ws) {
      try {
        this.ws.close(1000, 'left');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    for (const peerId of Array.from(this.remotePeers.keys())) {
      this.closeRemotePeer(peerId);
    }
    this.emitPeers();
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
    if (this.localAudioCtx) {
      this.localAudioCtx.close().catch(() => undefined);
      this.localAudioCtx = null;
    }
    this.localAnalyser = null;
    this.localDataArray = null;
  }
}
