/**
 * Web Push (VAPID) delivery for background notifications on phones/desktops.
 * Subscriptions live in Settings/push.json together with the generated VAPID keys.
 */
import fs from "node:fs";
import path from "node:path";
import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { settingsDir } from "../settings/store.ts";
import { log } from "../logger.ts";
import { isLobbyLike } from "../minecraft/lobby/worldKind.ts";
import type { DetectionEvent, DetectionKind, PushPrefs, PushSubscriptionInput, WorldKind } from "./types.ts";

interface StoredPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
  prefs: { captcha: boolean; detection: boolean };
}

interface PushStore {
  version: 1;
  vapid: { publicKey: string; privateKey: string };
  subscriptions: StoredPushSubscription[];
}

export interface PushPayload {
  type: "captcha" | "detection" | "test" | "clear";
  title: string;
  body: string;
  tag: string;
  url: string;
  link?: string | null;
  requireInteraction?: boolean;
  onlyHidden?: boolean;
  /** Delivery time-to-live in seconds (default 24h). Clear pushes use a short TTL. */
  ttl?: number;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  removed: number;
  total: number;
}

const DEFAULT_VAPID_SUBJECT = "mailto:fractalbot@users.noreply.github.com";
/** Pending captcha state expires so it is not kept in memory forever. */
const CAPTCHA_PENDING_TTL_MS = 60 * 60 * 1000;
const CAPTCHA_PENDING_MAX = 200;

function storePath(): string {
  return path.join(settingsDir(), "push.json");
}

function readStore(): PushStore | null {
  const file = storePath();
  if (!fs.existsSync(file)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<PushStore>;
    if (raw?.version !== 1 || !raw.vapid || !Array.isArray(raw.subscriptions)) return null;
    return raw as PushStore;
  } catch {
    return null;
  }
}

function writeStore(store: PushStore): void {
  const dir = settingsDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = storePath();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* ignore */
  }
}

function isValidSubscription(input: unknown): input is PushSubscriptionInput {
  if (!input || typeof input !== "object") return false;
  const sub = input as Partial<PushSubscriptionInput>;
  return (
    typeof sub.endpoint === "string" &&
    /^https:\/\//i.test(sub.endpoint) &&
    sub.endpoint.length <= 2048 &&
    !!sub.keys &&
    typeof sub.keys.p256dh === "string" &&
    sub.keys.p256dh.length > 0 &&
    typeof sub.keys.auth === "string" &&
    sub.keys.auth.length > 0
  );
}

function normalizePrefs(input: unknown): Partial<PushPrefs> {
  if (!input || typeof input !== "object") return {};
  const raw = input as Record<string, unknown>;
  const out: Partial<PushPrefs> = {};
  if (typeof raw.captcha === "boolean") out.captcha = raw.captcha;
  if (typeof raw.detection === "boolean") out.detection = raw.detection;
  return out;
}

export class WebPushService {
  private store: PushStore | null = null;
  private configured = false;
  private readonly subject = process.env.VAPID_SUBJECT || DEFAULT_VAPID_SUBJECT;
  /** Bot id -> last captcha push key/timestamp (prevents repeat pushes until login/offline/TTL). */
  private pendingCaptcha = new Map<string, { key: string; at: number }>();

  private pruneCaptchaPending(now = Date.now()): void {
    for (const [id, entry] of this.pendingCaptcha) {
      if (now - entry.at > CAPTCHA_PENDING_TTL_MS) this.pendingCaptcha.delete(id);
    }
    while (this.pendingCaptcha.size > CAPTCHA_PENDING_MAX) {
      const oldest = this.pendingCaptcha.keys().next().value as string | undefined;
      if (!oldest) break;
      this.pendingCaptcha.delete(oldest);
    }
  }

  /** Forget the pending captcha for a bot (after login) so a new captcha pushes again. */
  resetCaptchaState(botId?: string): void {
    this.pruneCaptchaPending();
    if (botId) this.pendingCaptcha.delete(botId);
    else this.pendingCaptcha.clear();
  }

  /** Forget pending captcha state and tell every subscribed device to close its notification. */
  async clearCaptcha(botId?: string): Promise<PushSendResult> {
    const id = String(botId || "").trim();
    this.resetCaptchaState(id || undefined);
    const tag = id ? `fractal-captcha-${id}` : "fractal-captcha";
    return this.deliver({ type: "clear", title: "", body: "", tag, url: "/#detect", ttl: 300 });
  }

  private load(): PushStore {
    if (this.store) return this.store;
    let store = readStore();
    if (!store) {
      const envPub = process.env.VAPID_PUBLIC_KEY || "";
      const envPriv = process.env.VAPID_PRIVATE_KEY || "";
      const vapid =
        envPub && envPriv ? { publicKey: envPub, privateKey: envPriv } : generateVAPIDKeys();
      store = { version: 1, vapid, subscriptions: [] };
      writeStore(store);
      if (!envPub || !envPriv) {
        log.info(`Web Push VAPID keys generated in ${storePath()}`);
      }
    } else if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      store.vapid = {
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      };
    }
    this.store = store;
    return store;
  }

  private configure(): void {
    if (this.configured) return;
    const store = this.load();
    setVapidDetails(this.subject, store.vapid.publicKey, store.vapid.privateKey);
    this.configured = true;
  }

  publicKey(): string {
    return this.load().vapid.publicKey;
  }

  list(): Array<{ endpoint: string; createdAt: string; prefs: { captcha: boolean; detection: boolean } }> {
    return this.load().subscriptions.map((s) => ({
      endpoint: s.endpoint,
      createdAt: s.createdAt,
      prefs: { ...s.prefs },
    }));
  }

  subscribe(input: PushSubscriptionInput, prefs?: PushPrefs): { count: number; updated: boolean } {
    if (!isValidSubscription(input)) throw new Error("invalid push subscription");
    const store = this.load();
    const incoming = normalizePrefs(prefs);
    const existing = store.subscriptions.find((s) => s.endpoint === input.endpoint);
    if (existing) {
      existing.keys = { p256dh: input.keys.p256dh, auth: input.keys.auth };
      existing.prefs = {
        captcha: incoming.captcha ?? existing.prefs.captcha,
        detection: incoming.detection ?? existing.prefs.detection,
      };
      writeStore(store);
      return { count: store.subscriptions.length, updated: true };
    }
    store.subscriptions.push({
      endpoint: input.endpoint,
      keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
      createdAt: new Date().toISOString(),
      prefs: { captcha: incoming.captcha ?? true, detection: incoming.detection ?? true },
    });
    writeStore(store);
    return { count: store.subscriptions.length, updated: false };
  }

  unsubscribe(endpoint: string): { count: number; removed: boolean } {
    const store = this.load();
    const before = store.subscriptions.length;
    store.subscriptions = store.subscriptions.filter((s) => s.endpoint !== endpoint);
    if (store.subscriptions.length !== before) writeStore(store);
    return { count: store.subscriptions.length, removed: store.subscriptions.length !== before };
  }

  updatePrefs(endpoint: string, prefs: PushPrefs): { count: number; updated: boolean } {
    const store = this.load();
    const existing = store.subscriptions.find((s) => s.endpoint === endpoint);
    if (!existing) return { count: store.subscriptions.length, updated: false };
    const incoming = normalizePrefs(prefs);
    existing.prefs = {
      captcha: incoming.captcha ?? existing.prefs.captcha,
      detection: incoming.detection ?? existing.prefs.detection,
    };
    writeStore(store);
    return { count: store.subscriptions.length, updated: true };
  }

  private async deliver(payload: PushPayload, filter?: (sub: StoredPushSubscription) => boolean): Promise<PushSendResult> {
    const store = this.load();
    const targets = store.subscriptions.filter((s) => (filter ? filter(s) : true));
    if (!targets.length) return { sent: 0, failed: 0, removed: 0, total: 0 };
    this.configure();
    const body = JSON.stringify(payload);
    let sent = 0;
    let failed = 0;
    const gone: string[] = [];
    await Promise.all(
      targets.map(async (sub) => {
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            body,
            { TTL: payload.ttl ?? 86_400, timeout: 10_000 },
          );
          sent += 1;
        } catch (error) {
          failed += 1;
          const statusCode = (error as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            gone.push(sub.endpoint);
          } else {
            log.warn(`Web Push delivery failed (${statusCode ?? "error"}): ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }),
    );
    if (gone.length) {
      store.subscriptions = store.subscriptions.filter((s) => !gone.includes(s.endpoint));
      writeStore(store);
    }
    return { sent, failed, removed: gone.length, total: targets.length };
  }

  async notifyCaptcha(
    botId: string,
    username: string | undefined,
    event: { reason: string; links: string[]; verificationCode?: string },
  ): Promise<PushSendResult> {
    const links = Array.isArray(event.links) ? event.links : [];
    const key = `${String(event.reason || "")}|${links.join("|")}|${event.verificationCode || ""}`;
    const now = Date.now();
    this.pruneCaptchaPending(now);
    const pending = this.pendingCaptcha.get(botId);
    if (pending && pending.key === key) {
      return { sent: 0, failed: 0, removed: 0, total: 0 };
    }
    const link = links.length ? links[0] : null;
    const codeLine = event.verificationCode ? `Code: ${event.verificationCode}\n` : "";
    const reason = String(event.reason || "Solve captcha").slice(0, 100);
    const body = link
      ? `${codeLine}${reason}\n${link}`
      : `${codeLine}${String(event.reason || "Solve the captcha with a normal client, then rejoin.").slice(0, 160)}`;
    const who = username ? `${username}: ` : "";
    const result = await this.deliver(
      {
        type: "captcha",
        title: `${who}6b6t captcha — action needed`,
        body,
        tag: `fractal-captcha-${botId}`,
        url: "/#detect",
        link,
        requireInteraction: true,
      },
      (sub) => sub.prefs.captcha,
    );
    if (result.sent > 0) {
      this.pendingCaptcha.set(botId, { key, at: now });
      this.pruneCaptchaPending(now);
    }
    return result;
  }

  async notifyDetection(
    botId: string,
    username: string | undefined,
    ev: DetectionEvent,
    prefs: Record<string, unknown> | undefined,
    worldKind: WorldKind | undefined,
  ): Promise<PushSendResult> {
    if (!ev?.kind || !detectionNotifyWanted(ev.kind, prefs)) {
      return { sent: 0, failed: 0, removed: 0, total: 0 };
    }
    const p = normalizeDetectionPrefs(prefs);
    if (!p.lobby && isLobbyLike(ev.worldKind || worldKind || "unknown")) {
      return { sent: 0, failed: 0, removed: 0, total: 0 };
    }
    const title = detectionTitle(ev.kind);
    const body = String(ev.message || ev.label || ev.kind).slice(0, 160);
    const tag = `fractal-det-${botId}-${ev.kind}-${ev.label || "x"}`.slice(0, 64);
    const who = username ? `${username}: ` : "";
    return this.deliver(
      {
        type: "detection",
        title: `${who}${title}`,
        body,
        tag,
        url: "/#detect",
        onlyHidden: p.onlyHidden,
      },
      (sub) => sub.prefs.detection,
    );
  }

  async sendTest(endpoint?: string): Promise<PushSendResult> {
    const targets = endpoint
      ? this.load().subscriptions.filter((s) => s.endpoint === endpoint)
      : this.load().subscriptions;
    if (!targets.length) throw new Error("no push subscriptions yet — enable notifications on your phone first");
    return this.deliver(
      {
        type: "test",
        title: "Fractal notifications on",
        body: "Background push works on this device.",
        tag: "fractal-push-test",
        url: "/",
      },
      endpoint ? (sub) => sub.endpoint === endpoint : undefined,
    );
  }
}

export function normalizeDetectionPrefs(prefs: Record<string, unknown> | undefined) {
  const raw = prefs || {};
  const pick = (key: string, fallback: boolean) =>
    typeof raw[key] === "boolean" ? (raw[key] as boolean) : fallback;
  return {
    playerEnter: pick("playerEnter", true),
    playerLeave: pick("playerLeave", false),
    combat: pick("combat", true),
    crystals: pick("crystals", false),
    tnt: pick("tnt", false),
    explosions: pick("explosions", false),
    onlyHidden: pick("onlyHidden", true),
    lobby: pick("lobby", false),
  };
}

export function detectionNotifyWanted(kind: DetectionKind, prefs: Record<string, unknown> | undefined): boolean {
  const p = normalizeDetectionPrefs(prefs);
  if (kind === "player_enter") return p.playerEnter;
  if (kind === "player_leave") return p.playerLeave;
  if (kind === "attacked" || kind === "death" || kind === "hurt") return p.combat;
  if (kind === "crystal_spawn" || kind === "crystal_gone") return p.crystals;
  if (kind === "tnt_spawn" || kind === "tnt_gone") return p.tnt;
  if (kind === "explosion") return p.explosions;
  return false;
}

export function detectionTitle(kind: DetectionKind): string {
  if (kind === "player_enter") return "Player nearby";
  if (kind === "player_leave") return "Player left range";
  if (kind === "attacked" || kind === "hurt") return "Under attack";
  if (kind === "death") return "Bot died";
  if (kind.startsWith("crystal")) return "Crystal";
  if (kind.startsWith("tnt")) return "TNT";
  if (kind === "explosion") return "Explosion";
  return "Detection";
}
