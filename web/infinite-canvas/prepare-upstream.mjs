import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function prepareUpstream(root, here) {
  async function patch(file, replacements) {
    const path = join(root, file)
    let content = await readFile(path, 'utf8')
    for (const [before, after] of replacements) {
      if (!content.includes(before)) throw new Error(`Upstream patch did not match ${file}: ${before}`)
      content = content.replaceAll(before, after)
    }
    await writeFile(path, content)
  }

  const app = 'apps/web/src'
  const workbench = 'packages/workbench/src'
  await copyFile(join(here, 'site.ts'), join(root, workbench, 'site.ts'))
  await patch('apps/web/index.html', [
    ['<script src="/config.js"></script>', ''],
    ['localStorage.getItem("infinite-canvas:theme_store")', 'localStorage.getItem("infinite-canvas-v1:theme_store")'],
    ['s.state && s.state.theme === "light" ? "light" : "dark"', 's.state && s.state.baseTheme === "dark" ? "dark" : "light"'],
  ])
  await patch(`${app}/main.tsx`, [
    ['import { startBrowser } from "@infinite-canvas/workbench/startup/browser";',
      'import { connectSite } from "@workbench/site";'],
    ['void startBrowser()', 'void connectSite().then(async () => (await import("@infinite-canvas/workbench/startup/browser")).startBrowser())'],
  ])
  await patch(`${app}/bootstrap.tsx`, [
    ['import { initAnalytics } from "@/lib/analytics";\n', ''],
    ['initAnalytics();\n', ''],
  ])
  await patch(`${app}/router.tsx`, [
    ['import { AnalyticsTracker } from "@/components/layout/analytics-tracker";\n', ''],
    ['                <AnalyticsTracker />\n', ''],
    ['createBrowserRouter', 'createHashRouter'],
  ])
  await patch(`${workbench}/stores/use-theme-store.ts`, [
    ['baseTheme: "dark",\n            theme: "dark",', 'baseTheme: "light",\n            theme: "light",'],
  ])
  // The host provides the outer navigation; retain the workbench's own drawer and history sidebar.
  await patch(`${workbench}/layouts/user-layout.tsx`, [
    ['import { Puzzle } from "lucide-react";', 'import { PanelLeftOpen, Puzzle } from "lucide-react";'],
    ['import { AppTopBar } from "@workbench/components/layout/app-top-bar";',
      'import { MobileNavDrawer } from "@workbench/components/layout/mobile-nav-drawer";'],
    ['localStorage.getItem("workbench-sidebar-collapsed") === "1"',
      'localStorage.getItem("workbench-sidebar-collapsed") !== "0"'],
    ['{sidebar && isDesktop ? <AppSidebar items={items} brand={brand} collapsed={sidebarCollapsed} onToggle={toggleSidebar} /> : null}',
      '{sidebar && isDesktop && !sidebarCollapsed ? <AppSidebar items={items} brand={brand} onToggle={toggleSidebar} /> : null}'],
    ['<div className="flex min-h-0 min-w-0 flex-1 flex-col">\n            {sidebar && isDesktop ? <AppTopBar actions={actions} /> : sidebar && !isDesktop ? <div>{navigation}</div> : null}',
      `<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {sidebar && isDesktop ? <>
                {sidebarCollapsed ? <button type="button" onClick={toggleSidebar} aria-label="展开侧栏" title="展开侧栏" className="absolute bottom-4 left-4 z-20 grid size-9 place-items-center rounded-full border border-border bg-background text-foreground shadow-sm hover:bg-muted">
                    <PanelLeftOpen className="size-4" />
                </button> : <div className="absolute right-4 top-2 z-20">{actions}</div>}
            </> : sidebar ? <header className="flex h-14 shrink-0 items-center border-b border-border bg-background px-3"><MobileNavDrawer items={items} /></header> : null}`],
  ])
  // The host supplies site navigation; keep the canvas tools in the status bar.
  await patch(`${workbench}/components/layout/builtin-application-actions.tsx`, [
    ['{ BookOpen, Bot, Keyboard, Settings2 }', '{ Bot, Keyboard, Settings2 }'],
    ['import { DOCS_URL } from "@workbench/constant/env";\n', ''],
    ['import { GitHubLink } from "./github-link";\n', ''],
    ['import { VersionReleaseModal } from "./version-release-modal";\n', ''],
    ['                    { id: "builtin:docs", type: "external", title: "文档", icon: <BookOpen className="size-4" />, href: DOCS_URL },\n', ''],
    ['                    { id: "builtin:version", type: "content", title: "查看版本更新", content: <VersionReleaseModal style={style} /> },\n', ''],
    ['                    { id: "builtin:github", type: "content", title: "GitHub", content: <GitHubLink className="size-7 bg-transparent text-base hover:bg-transparent dark:hover:bg-transparent" style={style} /> },\n', ''],
  ])
  await patch(`${workbench}/components/layout/mobile-nav-drawer.tsx`, [
    ['items-center justify-center text-muted-foreground md:hidden',
      'items-center justify-center text-muted-foreground'],
  ])
  await patch(`${workbench}/utils/indexed-db.ts`, [
    ['/** 1.0', 'import { accountKey } from "@workbench/site";\n\n/** 1.0'],
    ...['infinite-canvas-v1', 'infinite-canvas-v1-plugins', 'infinite-canvas-v1-plugin-files'].map((name) => [`= "${name}";`, `= accountKey("${name}");`]),
  ])
  await patch(`${workbench}/startup/browser.ts`, [
    ['import { initializePlugins }', 'import { createSiteChannels, sitePlugins } from "@workbench/site";\nimport { initializePlugins }'],
    ['    const { createBrowserChannels } = await import("../services/channels/browser");\n    initializeChannels(createBrowserChannels());',
      '    initializeChannels(createSiteChannels());'],
    ['    const { createBrowserPlugins } = await import("../services/plugins/browser");\n    initializePlugins(createBrowserPlugins());',
      '    initializePlugins(sitePlugins);'],
  ])
  // The hosted channel and its call scripts come from the site, not user settings.
  await patch(`${workbench}/components/layout/app-config-modal.tsx`, [
    ['Network, Palette, Pencil, Puzzle, Server, Settings2, SlidersHorizontal, Upload', 'Network, Palette, Puzzle, Server, Settings2, Upload'],
    ['import { ConfigChannels } from "./config-channels";\n', ''],
    ['    { id: "builtin:channels", title: "渠道", icon: <SlidersHorizontal className="size-[18px]" />, page: true, Content: ConfigChannels },\n', ''],
    ['            useConfigStore.setState({ configSelection: { tab: "builtin:channels" } });\n', ''],
    ['                {configIssue.channelId ? <Button type="button" variant="ghost" size="xs" className="shrink-0 self-start sm:self-center" onClick={() => useConfigStore.setState({ configSelection: { tab: "builtin:channels", channelId: configIssue.channelId!, groupId: configIssue.groupId } })}><Pencil aria-hidden className="size-3.5" />编辑此分组</Button> : null}\n', ''],
  ])
  await patch(`${workbench}/components/model-picker.tsx`, [
    ['placeholder, onMissingConfig }: ModelPickerProps', 'placeholder }: ModelPickerProps'],
    ['                if (nextOpen && !options.length && config.channelMode === "local") onMissingConfig?.();\n', ''],
    ['emptyModelLabel(config, capability)', 'emptyModelLabel(capability)'],
    ['function emptyModelLabel(config: AiConfig, capability?: ModelCapability) {\n    const label = capability ? modelCapabilityLabels[capability] : "";\n    if (capability && config.models.length) return `请先在渠道里为${label}指定模型`;\n    return config.models.length ? `暂无匹配的${label}模型` : "请先到配置里添加渠道和模型";\n}',
      'function emptyModelLabel(capability?: ModelCapability) {\n    const label = capability ? modelCapabilityLabels[capability] : "";\n    return `本站暂无可用的${label}模型`;\n}'],
  ])
  await patch(`${workbench}/pages/create/use-create-agent.ts`, [
    ['当前调用方式不支持工具调用，请在渠道设置中选择支持工具调用的文本模型或调用方式。', '当前模型不支持工具调用，请选择支持工具调用的文本模型。'],
    ['本次 Agent 运行没有完成，请检查模型与渠道设置后重试。', '本次 Agent 运行没有完成，请重试或更换文本模型。'],
  ])
  await patch(`${workbench}/services/config-file.ts`, [
    ['import { callScriptsSaved, updateCallScripts, useCallScriptStore } from "@workbench/stores/use-call-script-store";\n', ''],
    ['import { updateChannels, channelWrites, useConfigStore, type AiConfig }', 'import { useConfigStore, type AiConfig }'],
    ['await Promise.all([callScriptsSaved, channelWrites.flush(), workspaceConfigWrites.flush()]);', 'await workspaceConfigWrites.flush();'],
    ['    const { scripts, removedBuiltinIds } = useCallScriptStore.getState();\n', ''],
    ['config, callScripts: { scripts, removedBuiltinIds }, syncConnections', 'config: { ...config, channels: [], models: [], baseUrl: "", apiKey: "" }, callScripts: { scripts: [], removedBuiltinIds: [] }, syncConnections'],
    [`    const config = data.config;
    await Promise.all([channelWrites.flush(), workspaceConfigWrites.flush()]);
    const { scripts, removedBuiltinIds } = data.callScripts;
    await updateCallScripts(() => ({ scripts, removedBuiltinIds }));
    const currentGroups = useConfigStore.getState().config.channels.flatMap((channel) => channel.groups);
    void updateChannels(config.channels.map((channel) => ({ ...channel, groups: channel.groups.map((group) => {
        const current = currentGroups.find((item) => item.id === group.id);
        return { ...group, hasApiKey: Boolean(group.apiKey || (group.hasApiKey && (current?.apiKey || current?.hasApiKey))) };
    }) })));
    await channelWrites.flush();`, '    await workspaceConfigWrites.flush();'],
    ['    useConfigStore.setState({ config: { ...config, channels: useConfigStore.getState().config.channels } });',
      '    useConfigStore.setState(({ config }) => ({ config: { ...config, ...data.config, channelMode: config.channelMode, baseUrl: config.baseUrl, apiKey: config.apiKey, channels: config.channels, models: config.models } }));'],
  ])
  await patch(`${workbench}/stores/use-call-script-store.ts`, [
    ['import { create } from "zustand";', 'import { create } from "zustand";\nimport { siteCallScriptIds } from "@workbench/site";'],
    ['    return [...builtinCallScripts.filter((script) => !removedBuiltinIds.includes(script.id)), ...pluginScripts, ...saved];',
      '    return [...builtinCallScripts.filter((script) => siteCallScriptIds.has(script.id) || !removedBuiltinIds.includes(script.id)), ...pluginScripts.filter((script) => !siteCallScriptIds.has(script.id)), ...saved.filter((script) => !siteCallScriptIds.has(script.id))];'],
  ])
  await patch(`${workbench}/stores/use-config-store.ts`, [
    ['import { StorageError }', 'import { accountKey } from "@workbench/site";\nimport { StorageError }'],
    ['name: CONFIG_STORE_KEY,', 'name: accountKey(CONFIG_STORE_KEY),'],
    ['configSelection: { tab: "builtin:channels" },', 'configSelection: { tab: "builtin:external-agent" },'],
    ['tab = "builtin:channels", configModel', 'tab = "builtin:external-agent", configModel'],
    ['configSelection: { tab }, configModel', 'configSelection: { tab: tab === "builtin:channels" ? "builtin:external-agent" : tab }, configModel'],
    ['请添加该模型，或在生成面板重新选择对应分组的模型。', '请在生成面板重新选择可用的模型。'],
    ['请编辑该渠道并填写服务地址。', '请联系站点管理员。'],
    ['请编辑该分组并填写 API Key。', '请联系站点管理员。'],
    ['请在渠道设置中选择。', '请选择其他模型或联系站点管理员。'],
    ['请在渠道设置中重新选择。', '请选择其他模型或联系站点管理员。'],
    ['请重新选择或补全调用脚本。', '请选择其他模型或联系站点管理员。'],
    ['    void importChannelFromUrl();\n', ''],
  ])
  await patch(`${workbench}/services/network/browser.ts`, [
    ['import { normalizeLocalProxyUrl', 'import { siteRelayOrigin } from "@workbench/site";\nimport { normalizeLocalProxyUrl'],
    ['            const { proxyEnabled', '            if (url.startsWith(`${siteRelayOrigin}/`)) return url;\n            const { proxyEnabled'],
  ])
  await patch(`${workbench}/services/api/model-plugin.ts`, [
    ['import { network }', 'import { siteFetch } from "@workbench/site";\nimport { network }'],
    ['        mapUrl: network.url,', '        mapUrl: network.url,\n        fetch: siteFetch,'],
    ['        toPublicUrl: async (source) => {\n            const { toPublicMediaUrl } = await import("@workbench/services/object-storage");\n            return toPublicMediaUrl(source, signal);\n        },',
      '        toPublicUrl: async () => { throw new Error("本站画布仅在浏览器保存素材"); },'],
  ])
  await patch(`${workbench}/services/api/models/browser.ts`, [
    ['import { network }', 'import { siteFetch } from "@workbench/site";\nimport { network }'],
    ['await fetch(target, init)', 'await siteFetch(target, init)'],
  ])
  await patch('packages/model-runtime/src/script.ts', [
    ['    mapUrl: (url: string) => string;', '    mapUrl: (url: string) => string;\n    fetch?: typeof globalThis.fetch;'],
    ['onUpstream: RequestOptions["onUpstream"]) {', 'onUpstream: RequestOptions["onUpstream"], transport?: ScriptHost["fetch"]) {\n    if (transport) request = { ...request, adapter: "fetch", env: { fetch: transport } };'],
    ['}, options?.onUpstream);', '}, options?.onUpstream, host.fetch);'],
    ['await fetch(host.mapUrl(url),', 'await (host.fetch ?? fetch)(host.mapUrl(url),'],
  ])
  await copyFile(join(here, 'canvas-image-request.ts'), join(root, workbench, 'services/api/canvas-image-request.ts'))
  await patch(`${workbench}/stores/use-config-store.ts`, [
    ['canvasImageCount: "3",', 'canvasImageCount: "1",'],
  ])
  await patch(`${workbench}/pages/canvas/hooks/use-node-generation.ts`, [
    ['import { requestEdit, requestGeneration, requestImageQuestion } from "@workbench/services/api/image";',
      'import { requestImageQuestion } from "@workbench/services/api/image";\nimport { requestCanvasImage } from "@workbench/services/api/canvas-image-request";'],
    ['const image = refs.length\n                        ? await requestEdit({ ...imageConfig, count: "1" }, context.prompt, refs, options).then((items) => items[0])\n                        : await requestGeneration({ ...imageConfig, count: "1" }, context.prompt, options).then((items) => items[0]);',
      'const image = await requestCanvasImage({ ...imageConfig, count: "1" }, context.prompt, refs, options);'],
    ['const image = referenceImages.length\n                                    ? await requestEdit({ ...generationConfig, count: "1" }, effectivePrompt, referenceImages, options).then((items) => items[0])\n                                    : await requestGeneration({ ...generationConfig, count: "1" }, effectivePrompt, options).then((items) => items[0]);',
      'const image = await requestCanvasImage({ ...generationConfig, count: "1" }, effectivePrompt, referenceImages, options);'],
    ['const image = useReferenceImages\n                    ? await requestEdit(generationConfig, prompt, retryImages, options).then((items) => items[0])\n                    : await requestGeneration(generationConfig, prompt, options).then((items) => items[0]);',
      'const image = await requestCanvasImage(generationConfig, prompt, useReferenceImages ? retryImages : [], options);'],
    ['                if (rootId !== nodeId) finishGenerationRequest(rootId, controller);', `                if (mode === "image" && controller.signal.aborted && controller.signal.reason?.message !== "task-stop" && !session.signal.aborted && generationRequestsRef.current.get(rootId)?.controller === controller) {
                    setGenerationNodes((nodes) => nodes.map((node) => {
                        if (node.id !== rootId || node.metadata?.status !== NODE_STATUS_LOADING || node.metadata.tasks?.length) return node;
                        const hasImage = node.metadata.storageKey || node.metadata.content;
                        return { ...node, metadata: { ...node.metadata, status: hasImage ? NODE_STATUS_SUCCESS : NODE_STATUS_ERROR, errorDetails: hasImage ? undefined : "请求已取消", images: node.metadata.images?.map((image) => image.status === NODE_STATUS_LOADING ? { ...image, status: NODE_STATUS_ERROR, errorDetails: "请求已取消" } : image) } };
                    }));
                }
                if (rootId !== nodeId) finishGenerationRequest(rootId, controller);`],
    ['if (!resultAccepted) throw new PluginError("PLUGIN_OPERATION_FAILED");\n                    return;','return;'],
    ['status: resultAccepted ? NODE_STATUS_SUCCESS : NODE_STATUS_ERROR, errorDetails: resultAccepted ? undefined : firstError || "全部图片生成失败"',
      'status: resultAccepted || node.metadata?.storageKey || node.metadata?.content ? NODE_STATUS_SUCCESS : NODE_STATUS_ERROR, errorDetails: resultAccepted ? undefined : firstError || "全部图片生成失败"'],
    ['if (!resultAccepted && !hasFailure) throw failedReceipt?.reason ?? new PluginError("PLUGIN_INACTIVE");',
      'if (!resultAccepted && !hasFailure && failedReceipt) throw failedReceipt.reason;'],
  ])
  await patch(`${workbench}/pages/canvas/hooks/image-edit-generation.ts`, [
    ['import { requestEdit } from "@workbench/services/api/image";',
      'import { requestCanvasImage } from "@workbench/services/api/canvas-image-request";'],
    ['const image = (await requestEdit(config, prompt, references, options))[0];',
      'const image = await requestCanvasImage(config, prompt, references, options);'],
  ])
  await patch(`${workbench}/lib/canvas/canvas-session-media.ts`, [
    ['import { uploadImage, type UploadedImage } from "@workbench/services/image-storage";',
      'import { imageBlobDimensions, readImageBlob, resolveImageInput, saveImageBlob, type UploadedImage } from "@workbench/services/image-storage";\nimport { ModelExecutionError } from "@infinite-canvas/shared/model-http";'],
    ['    const { url, ...image } = await uploadImage(input, { signal });\n    if (!url.startsWith("blob:")) return { ...image, url };\n    URL.revokeObjectURL(url);\n    return image;', `    const deadline = AbortSignal.timeout(30_000);
    const transfer = AbortSignal.any([signal, deadline]);
    try {
        const source = await resolveImageInput(input, { signal: transfer });
        if ("external" in source) return source.external;
        const blob = "blob" in source ? source.blob : await readImageBlob(source.storageKey, source.url, { signal: transfer });
        const dimensions = await imageBlobDimensions(blob, transfer);
        // Persist the original before updating the node; thumbnails are built lazily by the view.
        const storageKey = "storageKey" in source ? source.storageKey : await saveImageBlob(blob, false);
        transfer.throwIfAborted();
        return { ...dimensions, storageKey, bytes: blob.size, mimeType: blob.type.startsWith("image/") ? blob.type : "" };
    } catch {
        signal.throwIfAborted();
        throw new ModelExecutionError(deadline.aborted ? "MODEL_TIMEOUT" : "MODEL_RESULT_MISSING");
    }`],
  ])
  await patch(`${workbench}/services/image-storage.ts`, [
    ['export async function saveImageBlob(blob: Blob) {', 'export async function saveImageBlob(blob: Blob, makeThumbnail = true) {'],
    ['    await createImageThumbnail(blob).then', '    if (makeThumbnail) await createImageThumbnail(blob).then'],
    ['export async function loadImagePreview(storageKey?: string) {\n    if (!storageKey) return undefined;\n    const cached = previewUrls.get(storageKey);\n    if (cached) return cached;', `const pendingPreviews = new Map<string, Promise<string | undefined>>();
export async function loadImagePreview(storageKey?: string) {
    if (!storageKey) return undefined;
    const cached = previewUrls.get(storageKey);
    if (cached) return cached;
    const pending = pendingPreviews.get(storageKey);
    if (pending) return pending;
    const task = buildImagePreview(storageKey).finally(() => pendingPreviews.delete(storageKey));
    pendingPreviews.set(storageKey, task);
    return task;
}

async function buildImagePreview(storageKey: string) {`],
    ['        preview = original && await createImageThumbnail(original).catch(() => undefined) || null;\n        if (!preview) return undefined;\n        await storage.previews.setItem(storageKey, preview);', `        if (!original) return undefined;
        const thumbnail = await createImageThumbnail(original).catch(() => undefined);
        preview = thumbnail || original;
        if (thumbnail) void storage.previews.setItem(storageKey, thumbnail).catch((error) => console.error("[images] thumbnail cache", error));`],
  ])
  await patch(`${workbench}/components/canvas/nodes/image.tsx`, [
    ['hasImage ? previewUrlFor(resource.storageKey) : undefined', 'hasImage ? previewUrlFor(resource.storageKey) || resource.url : undefined'],
  ])
  // Upstream string literals refer to public assets at the standalone site's root.
  for (const dir of [app, workbench, 'packages/model-runtime/src']) {
    const folder = join(root, dir)
    for (const name of await readdir(folder, { recursive: true })) {
      if (!/\.(tsx?|css)$/.test(name)) continue
      const path = join(folder, name)
      const source = await readFile(path, 'utf8')
      const updated = source.replaceAll(/(["'`(])\/(icons\/|agents\/|sponsors\/|logo\.svg)/g, '$1/canvas-workbench/$2')
      if (source !== updated) await writeFile(path, updated)
    }
  }
}