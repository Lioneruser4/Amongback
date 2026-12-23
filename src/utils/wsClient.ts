import type { ClientMessage, ServerMessage } from '../shared/types.ts';

const DEFAULT_RENDER_SERVER = 'https://amongback.onrender.com';

function resolveWsUrl(): string {
  const envBase = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (envBase) {
    const normalized = envBase.replace(/\/+$/, '');
    if (normalized.startsWith('ws://') || normalized.startsWith('wss://')) {
      return `${normalized}/ws`;
    }
    return `${normalized.replace(/^http/, 'ws')}/ws`;
  }

  const host = window.location.hostname;
  const isSameOriginHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app') ||
    host === 'amongback.onrender.com';

  if (!isSameOriginHost) {
    return `${DEFAULT_RENDER_SERVER.replace(/^http/, 'ws')}/ws`;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class GameSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private onMessage: (msg: ServerMessage) => void;
  private onStatusChange: (connected: boolean) => void;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private closedManually = false;

  constructor(opts: {
    onMessage: (msg: ServerMessage) => void;
    onStatusChange: (connected: boolean) => void;
  }) {
    this.url = resolveWsUrl();
    this.onMessage = opts.onMessage;
    this.onStatusChange = opts.onStatusChange;
    this.connect();
  }

  private connect() {
    if (this.closedManually) return;
    try {
      this.ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.onStatusChange(true);
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', t: Date.now() });
      }, 15000);
    };

    this.ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as ServerMessage;
        this.onMessage(msg);
      } catch {
        // ignore malformed packet
      }
    };

    this.ws.onclose = () => {
      this.clearPing();
      this.onStatusChange(false);
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      // onclose handles reconnect
    };
  }

  private clearPing() {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.closedManually || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }

  public send(msg: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public close() {
    this.closedManually = true;
    this.clearPing();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
