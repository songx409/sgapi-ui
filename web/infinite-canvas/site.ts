import type { ModelChannel, ModelGroup } from "@infinite-canvas/shared/channels";
import type { PluginAdapter } from "@infinite-canvas/shared/plugins";
import type { ChannelAdapter } from "@workbench/services/channels/runtime";

type ModelKind = "image" | "text" | "audio" | "video";
type SiteModel = { model: string; group: string; kind: ModelKind };
type SiteResponse = { id: number; ok: true; data: unknown } | { id: number; ok: false; error: string };

const scripts: Record<ModelKind, string> = {
    image: "openai-image",
    text: "openai-chat-text",
    audio: "openai-audio",
    video: "openai-video",
};

export const siteCallScriptIds = new Set(Object.values(scripts));

export const siteRelayOrigin = "https://newapi-canvas.invalid";
const groupMarker = "newapi-canvas-group:";
let account: number;
let connection: MessagePort;
let sequence = 0;

export function connectSite(): Promise<void> {
    return new Promise((resolve, reject) => {
        if (window.parent === window) {
            reject(new Error("请从站点顶部导航打开无限画布"));
            return;
        }
        const ready = (event: MessageEvent) => {
            if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== "newapi-canvas:connect") return;
            if (!Number.isSafeInteger(event.data.account) || event.data.account <= 0 || event.ports.length !== 1) return;
            window.removeEventListener("message", ready);
            clearTimeout(timeout);
            account = event.data.account;
            connection = event.ports[0];
            connection.start();
            resolve();
        };
        const timeout = window.setTimeout(() => {
            window.removeEventListener("message", ready);
            reject(new Error("无法连接到站点会话"));
        }, 10_000);
        window.addEventListener("message", ready);
    });
}

export function accountKey(name: string) {
    return `${name}:newapi:${account}`;
}

async function siteRequest<T>(operation: "models" | "token", signal?: AbortSignal): Promise<T> {
    const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000);
    requestSignal.throwIfAborted();
    const id = ++sequence;
    return new Promise((resolve, reject) => {
        const listening = new AbortController();
        const cleanup = () => {
            listening.abort();
            requestSignal.removeEventListener("abort", cancel);
        };
        const cancel = () => {
            cleanup();
            reject(requestSignal.reason);
        };
        requestSignal.addEventListener("abort", cancel, { once: true });
        connection.addEventListener("message", (event: MessageEvent<SiteResponse>) => {
            if (event.data.id !== id) return;
            cleanup();
            if (event.data.ok) resolve(event.data.data as T);
            else reject(new Error(event.data.error));
        }, { signal: listening.signal });
        connection.postMessage({ id, operation });
    });
}

export function createSiteChannels(): ChannelAdapter {
    async function load(): Promise<ModelChannel[]> {
        const models = await siteRequest<SiteModel[]>("models");
        const groups = new Map<string, ModelGroup>();
        for (const { group, model, kind } of models) {
            if (!Object.hasOwn(scripts, kind)) continue;
            let entry = groups.get(group);
            if (!entry) {
                entry = { id: encodeURIComponent(group), name: group, apiKey: groupMarker + encodeURIComponent(group), hasApiKey: true, models: [] };
                groups.set(group, entry);
            }
            entry.models.push({ name: model, capability: kind, scriptId: scripts[kind] });
        }
        return [{ id: "newapi", name: "New API", baseUrl: siteRelayOrigin, groups: [...groups.values()] }];
    }
    return {
        load,
        save: load,
        async listModels(_channel, group, _format, signal) {
            return (await siteRequest<SiteModel[]>("models", signal)).filter((item) => item.group === group.name).map((item) => item.model);
        },
    };
}

const allowedPosts = new Set([
    "/v1/chat/completions", "/v1/images/generations", "/v1/images/edits", "/v1/videos", "/v1/audio/speech",
]);

export async function siteFetch(input: RequestInfo | URL, init?: RequestInit) {
    const request = new Request(input, init);
    const address = new URL(request.url);
    if (address.origin !== siteRelayOrigin) return fetch(request);

    const marker = request.headers.get("Authorization");
    const method = request.method;
    const path = address.pathname;
    const allowed = method === "POST" ? allowedPosts.has(path) : method === "GET" && /^\/v1\/videos\/[\w.-]+(?:\/content)?$/.test(path);
    if (!allowed || !marker?.startsWith(`Bearer ${groupMarker}`) || address.search || address.username || address.password) {
        throw new Error("此调用方式无法通过本站中转");
    }
    const headers = new Headers(request.headers);
    const key = await siteRequest<string>("token", request.signal);
    request.signal.throwIfAborted();
    headers.set("Authorization", `Bearer ${key}`);
    headers.set("X-Canvas-Group", marker.slice(`Bearer ${groupMarker}`.length));
    // Fetch once. A deleted key is recreated by the session endpoint before the next call.
    const body = request.body ? await request.blob() : undefined;
    return fetch(new URL(path, location.origin), {
        method, body, signal: request.signal,
        headers, credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
    });
}

async function disabled(): Promise<never> {
    throw new Error("本站画布未启用第三方插件");
}

// Plugin clients run in the workbench document, which shares the signed-in site's origin.
export const sitePlugins: PluginAdapter = {
    list: async () => [],
    config: async () => ({ registry: `${location.origin}/canvas-workbench/plugins/index.json`, skipThirdPartyPlugins: true }),
    index: async () => ({ version: 1, plugins: [] }),
    configure: disabled,
    install: disabled,
    inspectPackage: disabled,
    installPackage: disabled,
    remove: disabled,
    enable: disabled,
    source: disabled,
    asset: disabled,
};
