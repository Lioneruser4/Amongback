import { getAcousticAt, VOICE_MAX_DISTANCE } from '../shared/mapData.ts';
import type { AcousticZone } from '../shared/mapData.ts';

interface PeerAudioNode {
  peerId: string;
  pc: RTCPeerConnection;
  source?: MediaStreamAudioSourceNode;
  analyser?: AnalyserNode;
  gain?: GainNode;
  panner?: PannerNode;
  wetGain?: GainNode;
  hiddenAudio?: HTMLAudioElement;
  rmsBuffer?: Float32Array<ArrayBuffer>;
  speaking: boolean;
  lastPos: { x: number; y: number; z: number };
  lastZone: AcousticZone;
}

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private convolvers: Partial<Record<AcousticZone, ConvolverNode>> = {};

  private localStream: MediaStream | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localRmsBuf: Float32Array<ArrayBuffer> | null = null;
  private micMuted = true;
  private micReady = false;
  private localSpeaking = false;

  private peers = new Map<string, PeerAudioNode>();
  private sendSignal: (targetId: string, payload: unknown) => void;
  private onSpeakingChange: (muted: boolean, speaking: boolean) => void;
  private onPeerSpeakingChange: (peerId: string, speaking: boolean) => void;
  private onMicError: (msg: string) => void;

  private echoEnabled = true;
  private sfxVolume = 0.85;
  private voiceVolume = 1.1;
  private masterVolume = 0.9;
  private listenerPos = { x: 0, y: 1.5, z: 0 };

  private noiseBuffer: AudioBuffer | null = null;

  constructor(opts: {
    sendSignal: (targetId: string, payload: unknown) => void;
    onSpeakingChange: (muted: boolean, speaking: boolean) => void;
    onPeerSpeakingChange: (peerId: string, speaking: boolean) => void;
    onMicError: (msg: string) => void;
  }) {
    this.sendSignal = opts.sendSignal;
    this.onSpeakingChange = opts.onSpeakingChange;
    this.onPeerSpeakingChange = opts.onPeerSpeakingChange;
    this.onMicError = opts.onMicError;
  }

  public unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this.voiceVolume;
      this.voiceGain.connect(this.masterGain);

      this.createNoiseBuffer();
      this.createReverbs();
      this.startAmbientHum();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.0;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private makeImpulse(durationSec: number, decay: number, bright = false): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        let sample = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
        if (!bright && i > 0) {
          sample = sample * 0.6 + d[i - 1] * 0.4;
        }
        d[i] = sample;
      }
    }
    return buf;
  }

  private createReverbs() {
    if (!this.ctx || !this.voiceGain) return;
    const specs: Record<AcousticZone, { dur: number; decay: number; bright: boolean; wet: number }> = {
      corridor: { dur: 0.45, decay: 2.8, bright: false, wet: 0.38 },
      small_room: { dur: 0.32, decay: 3.4, bright: false, wet: 0.22 },
      large_hall: { dur: 1.05, decay: 2.2, bright: false, wet: 0.48 },
      tiled: { dur: 0.72, decay: 2.0, bright: true, wet: 0.52 },
    };
    (Object.keys(specs) as AcousticZone[]).forEach((zone) => {
      const s = specs[zone];
      const conv = this.ctx!.createConvolver();
      conv.buffer = this.makeImpulse(s.dur, s.decay, s.bright);
      conv.connect(this.voiceGain!);
      this.convolvers[zone] = conv;
    });
  }

  private startAmbientHum() {
    if (!this.ctx || !this.sfxGain) return;
    this.humGain = this.ctx.createGain();
    this.humGain.gain.value = 0.025;
    this.humGain.connect(this.sfxGain);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.connect(this.humGain);

    this.humOsc = this.ctx.createOscillator();
    this.humOsc.type = 'sawtooth';
    this.humOsc.frequency.value = 60;
    this.humOsc.connect(filter);
    this.humOsc.start();

    this.humOsc2 = this.ctx.createOscillator();
    this.humOsc2.type = 'triangle';
    this.humOsc2.frequency.value = 120.4;
    this.humOsc2.connect(filter);
    this.humOsc2.start();
  }

  public setLightsOn(lightsOn: boolean) {
    if (!this.humGain || !this.ctx) return;
    this.humGain.gain.setTargetAtTime(lightsOn ? 0.024 : 0.004, this.ctx.currentTime, 0.2);
  }

  public setVolumes(master: number, sfx: number, voice: number) {
    this.masterVolume = master;
    this.sfxVolume = sfx;
    this.voiceVolume = voice;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(master, now, 0.05);
    this.sfxGain?.gain.setTargetAtTime(sfx, now, 0.05);
    this.voiceGain?.gain.setTargetAtTime(voice, now, 0.05);
  }

  public setEchoEnabled(enabled: boolean) {
    this.echoEnabled = enabled;
  }

  public async enableMic(): Promise<boolean> {
    this.unlock();
    if (this.micReady && this.localStream) {
      this.setMicMuted(false);
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onMicError('Bu cihazda mikrofon desteği bulunamadı.');
      return false;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false, // Keep natural soft-whisper vs loud-voice dynamics!
        },
        video: false,
      });
      this.micReady = true;
      this.micMuted = false;

      if (this.ctx) {
        const src = this.ctx.createMediaStreamSource(this.localStream);
        this.localAnalyser = this.ctx.createAnalyser();
        this.localAnalyser.fftSize = 256;
        this.localRmsBuf = new Float32Array(new ArrayBuffer(this.localAnalyser.frequencyBinCount * 4));
        src.connect(this.localAnalyser);
      }

      // Attach local audio track to all existing peer connections
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        track.enabled = true;
        for (const peer of this.peers.values()) {
          const sender = peer.pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (sender) {
            sender.replaceTrack(track).catch(() => {});
          } else {
            peer.pc.addTrack(track, this.localStream);
            this.renegotiatePeer(peer);
          }
        }
      }
      this.onSpeakingChange(false, false);
      return true;
    } catch {
      this.onMicError('Mikrofon izni verilmedi. Sesli sohbet kapalı.');
      return false;
    }
  }

  public setMicMuted(muted: boolean) {
    this.micMuted = muted;
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (muted && this.localSpeaking) {
      this.localSpeaking = false;
    }
    this.onSpeakingChange(this.micMuted, this.localSpeaking);
  }

  public isMicMuted(): boolean {
    return this.micMuted;
  }

  public isMicReady(): boolean {
    return this.micReady;
  }

  public async toggleMic(): Promise<boolean> {
    if (!this.micReady) {
      const ok = await this.enableMic();
      return ok;
    }
    this.setMicMuted(!this.micMuted);
    return !this.micMuted;
  }

  private createPeerConnection(peerId: string): PeerAudioNode {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    const node: PeerAudioNode = {
      peerId,
      pc,
      speaking: false,
      lastPos: { x: 0, y: 1.5, z: 0 },
      lastZone: 'corridor',
    };
    this.peers.set(peerId, node);

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal(peerId, { kind: 'ice', candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      this.attachRemoteStream(node, stream);
    };

    return node;
  }

  private attachRemoteStream(node: PeerAudioNode, stream: MediaStream) {
    this.unlock();
    if (!this.ctx || !this.voiceGain) return;

    // Workaround for Chromium/iOS WebView WebRTC MediaStream pumping into Web Audio
    if (node.hiddenAudio) {
      node.hiddenAudio.pause();
      node.hiddenAudio.srcObject = null;
    }
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.muted = true; // We play strictly via Web Audio spatial PannerNode!
    audioEl.srcObject = stream;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.play().catch(() => {});
    node.hiddenAudio = audioEl;

    node.source?.disconnect();
    node.source = this.ctx.createMediaStreamSource(stream);

    node.analyser = this.ctx.createAnalyser();
    node.analyser.fftSize = 256;
    node.rmsBuffer = new Float32Array(new ArrayBuffer(node.analyser.frequencyBinCount * 4));

    node.gain = this.ctx.createGain();
    node.gain.gain.value = 0;

    node.panner = this.ctx.createPanner();
    node.panner.panningModel = 'equalpower';
    node.panner.distanceModel = 'linear';
    node.panner.refDistance = 1.1;
    node.panner.maxDistance = VOICE_MAX_DISTANCE; // Strict 7m cutoff!
    node.panner.rolloffFactor = 1.0;

    node.wetGain = this.ctx.createGain();
    node.wetGain.gain.value = 0.35;

    node.source.connect(node.analyser);
    node.source.connect(node.gain);
    node.gain.connect(node.panner);
    node.panner.connect(this.voiceGain);

    const conv = this.convolvers.corridor;
    if (conv) {
      node.panner.connect(node.wetGain);
      node.wetGain.connect(conv);
    }
  }

  private async renegotiatePeer(node: PeerAudioNode) {
    try {
      const offer = await node.pc.createOffer({ offerToReceiveAudio: true });
      await node.pc.setLocalDescription(offer);
      this.sendSignal(node.peerId, { kind: 'sdp', sdp: node.pc.localDescription });
    } catch {
      // Ignore transient signaling error
    }
  }

  public async connectToPeers(localId: string, remoteIds: string[]) {
    // Cleanup departed peers
    const activeSet = new Set(remoteIds);
    for (const [id, peer] of this.peers.entries()) {
      if (!activeSet.has(id)) {
        peer.hiddenAudio?.pause();
        if (peer.hiddenAudio) peer.hiddenAudio.srcObject = null;
        peer.source?.disconnect();
        peer.gain?.disconnect();
        peer.panner?.disconnect();
        peer.wetGain?.disconnect();
        peer.pc.close();
        this.peers.delete(id);
      }
    }

    // Deterministic offer initiator to avoid glare (higher ID initiates)
    for (const peerId of remoteIds) {
      if (peerId === localId || this.peers.has(peerId)) continue;
      const node = this.createPeerConnection(peerId);
      if (localId > peerId) {
        await this.renegotiatePeer(node);
      }
    }
  }

  public async handleSignal(fromId: string, rawPayload: unknown) {
    const payload = rawPayload as { kind?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    if (!payload?.kind) return;
    const node = this.createPeerConnection(fromId);
    try {
      if (payload.kind === 'sdp' && payload.sdp) {
        await node.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        if (payload.sdp.type === 'offer') {
          const answer = await node.pc.createAnswer();
          await node.pc.setLocalDescription(answer);
          this.sendSignal(fromId, { kind: 'sdp', sdp: node.pc.localDescription });
        }
      } else if (payload.kind === 'ice' && payload.candidate) {
        await node.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      }
    } catch {
      // Ignore stale ICE / offer race
    }
  }

  public updateListener(x: number, y: number, z: number, yaw: number) {
    this.listenerPos.x = x;
    this.listenerPos.y = y;
    this.listenerPos.z = z;
    if (!this.ctx) return;

    const l = this.ctx.listener;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);

    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(0, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }

    // Check local mic speaking threshold
    if (this.localAnalyser && this.localRmsBuf && !this.micMuted) {
      this.localAnalyser.getFloatTimeDomainData(this.localRmsBuf);
      let sum = 0;
      for (let i = 0; i < this.localRmsBuf.length; i++) {
        sum += this.localRmsBuf[i] * this.localRmsBuf[i];
      }
      const rms = Math.sqrt(sum / this.localRmsBuf.length);
      const isNowSpeaking = rms > 0.025;
      if (isNowSpeaking !== this.localSpeaking) {
        this.localSpeaking = isNowSpeaking;
        this.onSpeakingChange(this.micMuted, this.localSpeaking);
      }
    }
  }

  // Updates each remote speaker's 3D position, whisper-to-distance falloff, and room echo
  public updatePeerPosition(peerId: string, x: number, y: number, z: number) {
    const node = this.peers.get(peerId);
    if (!node || !this.ctx) return;

    node.lastPos.x = x;
    node.lastPos.y = y + 1.48;
    node.lastPos.z = z;

    const dx = x - this.listenerPos.x;
    const dz = z - this.listenerPos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (node.panner) {
      if (node.panner.positionX) {
        const t = this.ctx.currentTime;
        node.panner.positionX.setValueAtTime(x, t);
        node.panner.positionY.setValueAtTime(y + 1.48, t);
        node.panner.positionZ.setValueAtTime(z, t);
      } else {
        node.panner.setPosition(x, y + 1.48, z);
      }
    }

    // Measure loudness so WHISPERING shrinks hearing radius (< 7m)
    let rms = 0;
    if (node.analyser && node.rmsBuffer) {
      node.analyser.getFloatTimeDomainData(node.rmsBuffer);
      let sum = 0;
      for (let i = 0; i < node.rmsBuffer.length; i++) {
        sum += node.rmsBuffer[i] * node.rmsBuffer[i];
      }
      rms = Math.sqrt(sum / node.rmsBuffer.length);
    }

    const speakingNow = rms > 0.022 && dist <= VOICE_MAX_DISTANCE;
    if (speakingNow !== node.speaking) {
      node.speaking = speakingNow;
      this.onPeerSpeakingChange(peerId, speakingNow);
    }

    if (node.gain) {
      let targetGain = 0;
      if (dist < VOICE_MAX_DISTANCE) {
        // Soft speech carries ~2.8m; loud speech carries full 7.0m
        const dynamicRange = Math.min(VOICE_MAX_DISTANCE, 2.5 + rms * 55);
        const att = Math.max(0, 1 - dist / dynamicRange);
        targetGain = att * att * 1.4;
      }
      node.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.05);
    }

    // Dynamic room echo based on acoustic zone
    if (node.wetGain && node.panner) {
      const zone = getAcousticAt(x, z);
      if (zone !== node.lastZone) {
        node.lastZone = zone;
        Object.values(this.convolvers).forEach((c) => {
          try {
            node.wetGain?.disconnect(c!);
          } catch {
            // ignore
          }
        });
        const conv = this.convolvers[zone];
        if (conv) node.wetGain.connect(conv);
      }
      const wetMap: Record<AcousticZone, number> = {
        corridor: 0.42,
        small_room: 0.22,
        large_hall: 0.55,
        tiled: 0.6,
      };
      node.wetGain.gain.setTargetAtTime(
        this.echoEnabled ? wetMap[zone] : 0,
        this.ctx.currentTime,
        0.1,
      );
    }
  }

  // Realistic procedural footsteps capped strictly at 7 meters!
  public playFootstep(x: number, y: number, z: number, surface: string, sprinting: boolean) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const dx = x - this.listenerPos.x;
    const dz = z - this.listenerPos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > VOICE_MAX_DISTANCE) return; // Strict 7m cutoff!

    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const stepGain = this.ctx.createGain();

    const jitter = 0.9 + Math.random() * 0.22;
    if (surface === 'tile') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150 * jitter;
      filter.Q.value = 2.1;
      osc.frequency.value = 140 * jitter;
    } else if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = 520 * jitter;
      filter.Q.value = 1.6;
      osc.frequency.value = 95 * jitter;
    } else if (surface === 'concrete') {
      filter.type = 'bandpass';
      filter.frequency.value = 780 * jitter;
      filter.Q.value = 1.4;
      osc.frequency.value = 115 * jitter;
    } else {
      // Damp Backrooms carpet
      filter.type = 'lowpass';
      filter.frequency.value = 390 * jitter;
      osc.frequency.value = 72 * jitter;
    }

    const baseAmp = (sprinting ? 0.34 : 0.2) * (1 - dist / VOICE_MAX_DISTANCE);
    stepGain.gain.setValueAtTime(0.0001, t);
    stepGain.gain.linearRampToValueAtTime(baseAmp, t + 0.012);
    stepGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

    oscGain.gain.setValueAtTime(baseAmp * 0.48, t);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

    const panner = this.ctx.createPanner();
    panner.distanceModel = 'linear';
    panner.refDistance = 0.8;
    panner.maxDistance = VOICE_MAX_DISTANCE;
    panner.positionX?.setValueAtTime(x, t);
    panner.positionY?.setValueAtTime(y + 0.1, t);
    panner.positionZ?.setValueAtTime(z, t);

    src.connect(filter);
    filter.connect(stepGain);
    stepGain.connect(panner);
    osc.connect(oscGain);
    oscGain.connect(panner);
    panner.connect(this.sfxGain);

    src.start(t);
    src.stop(t + 0.14);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playDoorSound(isOpen: boolean, locked = false) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (locked) {
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.setValueAtTime(95, t + 0.07);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.2);
      return;
    }
    osc.type = 'sawtooth';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isOpen ? 380 : 280;
    osc.frequency.setValueAtTime(isOpen ? 160 : 220, t);
    osc.frequency.exponentialRampToValueAtTime(isOpen ? 290 : 120, t + 0.22);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playBreakerClunk(lightsOn: boolean) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(lightsOn ? 90 : 180, t);
    osc.frequency.exponentialRampToValueAtTime(lightsOn ? 240 : 42, t + 0.35);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  public playAlarmPing(x: number, z: number) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const panner = this.ctx.createPanner();
    panner.distanceModel = 'linear';
    panner.refDistance = 2.0;
    panner.maxDistance = 18.0;
    panner.positionX?.setValueAtTime(x, t);
    panner.positionY?.setValueAtTime(1.5, t);
    panner.positionZ?.setValueAtTime(z, t);
    panner.connect(this.sfxGain);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.linearRampToValueAtTime(340, t + 0.28);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g);
    g.connect(panner);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  public playTaskSuccess() {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.14, t + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.28);
    });
  }

  public playAlertSting(danger = false) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = danger ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(danger ? 110 : 330, t);
    osc.frequency.exponentialRampToValueAtTime(danger ? 65 : 220, t + 0.45);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.55);
  }

  public dispose() {
    this.localStream?.getTracks().forEach((tr) => tr.stop());
    for (const peer of this.peers.values()) {
      peer.hiddenAudio?.pause();
      peer.pc.close();
    }
    this.peers.clear();
    this.humOsc?.stop();
    this.humOsc2?.stop();
    this.ctx?.close().catch(() => {});
  }
}
