import fs from "fs";
import FormData from "form-data";
import { Config } from "./config";
import { htmlToText, normalizeText } from "./text";
import { ConfirmedStatus } from "./bot";

export class MastodonError extends Error {}

export interface MastodonClient {
  get: (endpoint: string, params?: Record<string, unknown>) => Promise<{ data: any }>;
  post: (endpoint: string, params?: Record<string, unknown>) => Promise<{ data: any }>;
}

class FetchMastodonClient implements MastodonClient {
  private readonly apiUrl: string;
  constructor(private readonly config: Config) { this.apiUrl = `${config.instance.replace(/\/$/, "")}/api/v1/`; }
  async get(endpoint: string, params: Record<string, unknown> = {}): Promise<{ data: any }> {
    const url = new URL(endpoint, this.apiUrl);
    Object.entries(params).forEach(([key, value]) => { if (value !== undefined) url.searchParams.set(key, String(value)); });
    return this.request(url, { method: "GET" });
  }
  async post(endpoint: string, params: Record<string, unknown> = {}): Promise<{ data: any }> {
    if (endpoint === "media" && params.file) {
      const form = new FormData();
      form.append("file", params.file as fs.ReadStream);
      return this.request(new URL(endpoint, this.apiUrl), { method: "POST", body: form as any, headers: form.getHeaders() });
    }
    return this.request(new URL(endpoint, this.apiUrl), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
  }
  private async request(url: URL, init: RequestInit & { headers?: Record<string, string> }): Promise<{ data: any }> {
    try {
      const response = await fetch(url, { ...init, headers: { ...init.headers, authorization: `Bearer ${this.config.secret}` } });
      if (!response.ok) throw new Error("Mastodon request failed");
      return { data: await response.json() };
    } catch {
      throw new MastodonError("Mastodon request failed");
    }
  }
}
export const createMastodonClient = (config: Config): MastodonClient => new FetchMastodonClient(config);

export const getPreviousStatus = async (client: MastodonClient, config: Config): Promise<ConfirmedStatus | undefined> => {
  const identity = await client.get("accounts/verify_credentials");
  const id = identity.data?.id;
  if (typeof id !== "string" || !id.trim()) throw new MastodonError("Mastodon identity missing account id");
  const history = await client.get(`accounts/${encodeURIComponent(id)}/statuses`, { limit: 20 });
  if (!Array.isArray(history.data) || history.data.some((post: any) => !post || typeof post !== "object" || typeof post.content !== "string")) {
    throw new MastodonError("Invalid Mastodon history");
  }
  for (const post of history.data.slice(0, 20)) {
    if (post.reblog != null || post.in_reply_to_id != null || post.in_reply_to_account_id != null) continue;
    if (post.application?.name != null && post.application.name !== config.appName) continue;
    const text = htmlToText(post.content);
    const withoutHashtag = text.replace(/^#[^\s]+\s+/u, "");
    for (const candidate of [text, withoutHashtag]) {
      if (candidate === normalizeText(config.downMessage)) return "down";
      if (candidate === normalizeText(config.upMessage)) return "up";
    }
  }
  return undefined;
};

export const postStatus = async (client: MastodonClient, status: ConfirmedStatus, config: Config): Promise<void> => {
  const post: Record<string, unknown> = { status: `${config.hashtag ? `#${config.hashtag} ` : ""}${status === "up" ? config.upMessage : config.downMessage}` };
  if (config.image) {
    const path = status === "up" ? config.pathUp : config.pathDown;
    if (!path) throw new Error(`IMAGE=true but no image path configured for ${status} status`);
    const media = await client.post("media", { file: fs.createReadStream(path) });
    post.media_ids = [media.data.id];
  }
  await client.post("statuses", post);
};
