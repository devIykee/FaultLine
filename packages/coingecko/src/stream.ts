/** CoinGecko WebSocket client for the OnchainNewToken (G4) channel, with keep-alive and reconnect. */
import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { type G4Message, g4Message } from './schemas.js';

export const STREAM_URL = 'wss://stream.coingecko.com/v1';
const IDENT = JSON.stringify({ channel: 'OnchainNewToken' });

export type StreamState = 'idle' | 'connecting' | 'subscribed' | 'reconnecting' | 'stopped';

export interface StreamOptions {
  apiKey: string;
  url?: string;
  networks?: string[];
  eventTypes?: G4Message['ty'][];
  log?: (msg: string, extra?: Record<string, unknown>) => void;
  /** Called once per data message, for the credit meter. */
  onMessageCounted?: () => void;
}

export interface StreamEvents {
  token: [G4Message];
  state: [StreamState];
  /** Fires after every reconnect, so the caller can backfill. */
  reconnected: [];
}

export function backoffDelay(attempt: number, rnd = Math.random): number {
  const base = Math.min(60_000, 1000 * 2 ** attempt);
  return Math.round(base / 2 + rnd() * (base / 2));
}

export class G4Stream extends EventEmitter<StreamEvents> {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private stopped = false;
  private watchdog: NodeJS.Timeout | null = null;
  private everConnected = false;
  state: StreamState = 'idle';
  lastMessageAt: number | null = null;
  lastDataAt: number | null = null;
  messages = 0;

  constructor(private readonly o: StreamOptions) {
    super();
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.setState('stopped');
    if (this.watchdog) clearTimeout(this.watchdog);
    this.ws?.close();
  }

  private setState(s: StreamState) {
    this.state = s;
    this.emit('state', s);
  }

  private connect(): void {
    this.setState(this.everConnected ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(this.o.url ?? STREAM_URL, {
      headers: { 'x-cg-pro-api-key': this.o.apiKey },
      handshakeTimeout: 15_000,
    });
    this.ws = ws;
    const alive = () => {
      this.lastMessageAt = Date.now();
      if (this.watchdog) clearTimeout(this.watchdog);
      // The server pings every 10 s; 30 s of silence means the socket is dead.
      this.watchdog = setTimeout(() => ws.terminate(), 30_000);
      this.watchdog.unref?.();
    };
    ws.on('open', () => {
      alive();
      ws.send(JSON.stringify({ command: 'subscribe', identifier: IDENT }));
    });
    ws.on('ping', () => alive()); // ws answers pings with pongs automatically
    ws.on('message', (buf) => {
      alive();
      let msg: unknown;
      try {
        msg = JSON.parse(buf.toString());
      } catch {
        return;
      }
      this.handle(ws, msg);
    });
    ws.on('close', (code) => {
      if (this.watchdog) clearTimeout(this.watchdog);
      if (this.stopped) return;
      const delay = backoffDelay(this.attempt++);
      this.o.log?.('g4 socket closed, reconnecting', { code, delayMs: delay });
      this.setState('reconnecting');
      setTimeout(() => this.connect(), delay).unref?.();
    });
    ws.on('error', (e) => this.o.log?.('g4 socket error', { message: e.message }));
  }

  private handle(ws: WebSocket, msg: unknown): void {
    if (!msg || typeof msg !== 'object') return;
    const m = msg as Record<string, unknown>;
    if (m.type === 'ping' || m.type === 'welcome') return;
    if (m.type === 'confirm_subscription') {
      ws.send(
        JSON.stringify({
          command: 'message',
          identifier: IDENT,
          data: JSON.stringify({
            network_ids: this.o.networks ?? ['solana'],
            event_types: this.o.eventTypes ?? ['launchpad_new', 'launchpad_graduated', 'dex_new'],
            action: 'set_filter',
          }),
        }),
      );
      return;
    }
    if (m.type === 'reject_subscription' || (typeof m.code === 'number' && m.code >= 4000)) {
      this.o.log?.('g4 subscription rejected', { code: m.code, message: m.message });
      return;
    }
    if (m.code === 2000) {
      const wasConnected = this.everConnected;
      this.everConnected = true;
      this.attempt = 0;
      this.setState('subscribed');
      if (wasConnected) this.emit('reconnected');
      return;
    }
    // Data can arrive bare or wrapped in an Action Cable style { message: {...} } envelope.
    const payload = (m.message && typeof m.message === 'object' ? m.message : m) as Record<string, unknown>;
    if (!payload.ty) return;
    const parsed = g4Message.safeParse(payload);
    if (!parsed.success) return;
    this.messages++;
    this.lastDataAt = Date.now();
    this.o.onMessageCounted?.();
    this.emit('token', parsed.data);
  }
}
