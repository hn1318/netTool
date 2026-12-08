// 核心下载的全局单例状态。
//
// 作用：把「下载中 / 进度 / 已安装核心 / 版本列表」等状态从 CoreDownload 组件里
// 提升到模块级单例。这样在下载过程中切换到其它页面时：
//   1. 组件卸载不会丢失进度（状态仍在单例里）；
//   2. core-download 事件监听只注册一次、常驻，下载不会因为离开页面而“看起来停止”；
//   3. 下载在后台完成时仍会更新状态并弹出通知，回到页面即可看到 100% 与已安装核心。
import { reactive } from "vue";
import {
  detectPlatform,
  listFrpReleases,
  downloadFrp,
  verifyCore,
  revealPath,
  onCoreDownload,
  loadStore,
  saveStore,
  STORE_KEYS,
  FRP_VERSION_FALLBACK,
} from "../api";
import { toast } from "./toast";
import type { CoreProgress, InstalledCore, ReleaseInfo } from "../types";

interface CoreDownloadState {
  os: string;
  arch: string;
  osLocked: boolean;
  archLocked: boolean;
  releases: ReleaseInfo[];
  selected: string;
  installed: InstalledCore | null;
  downloading: boolean;
  verifying: boolean;
  progress: CoreProgress | null;
  error: string;
  notice: string;
  source: "github" | "builtin" | "loading";
  loadingReleases: boolean;
  loadingPlatform: boolean;
  /** 平台与版本列表是否已完成首次加载 */
  ready: boolean;
}

export const coreState = reactive<CoreDownloadState>({
  os: "windows",
  arch: "amd64",
  osLocked: false,
  archLocked: false,
  releases: [],
  selected: loadStore<string>(STORE_KEYS.frpVersion, FRP_VERSION_FALLBACK[0].tag),
  installed: null,
  downloading: false,
  verifying: false,
  progress: null,
  error: "",
  notice: "",
  source: "loading",
  loadingReleases: true,
  loadingPlatform: true,
  ready: false,
});

let listenerRegistered = false;
let initPromise: Promise<void> | null = null;
let unlistenCore: (() => void) | undefined;

/** 常驻监听下载进度事件（只注册一次，组件卸载也不移除） */
function ensureListener() {
  if (listenerRegistered) return;
  listenerRegistered = true;
  onCoreDownload((p) => {
    coreState.progress = p;
  })
    .then((un) => {
      unlistenCore = un;
    })
    .catch(() => {
      listenerRegistered = false;
    });
}

export function selectVersion(tag: string) {
  coreState.selected = tag;
  saveStore(STORE_KEYS.frpVersion, tag);
}

async function loadPlatform() {
  coreState.loadingPlatform = true;
  try {
    const p = await detectPlatform();
    coreState.os = p.os;
    coreState.arch = p.arch;
    coreState.osLocked = true;
    coreState.archLocked = true;
    coreState.installed = p.installed;
  } catch (e) {
    console.error(e);
    coreState.error = "平台识别失败，请手动选择操作系统与架构";
  } finally {
    coreState.loadingPlatform = false;
  }
}

async function loadReleases() {
  coreState.loadingReleases = true;
  coreState.source = "loading";
  try {
    const list = await listFrpReleases(8);
    if (list.length) {
      coreState.releases = list;
      coreState.source = "github";
      if (!coreState.releases.some((r) => r.tag === coreState.selected)) {
        coreState.selected = list[0].tag;
      }
    } else {
      throw new Error("GitHub 未返回可用版本");
    }
  } catch (e) {
    console.warn("读取 GitHub 版本列表失败，使用内置回退列表", e);
    coreState.releases = FRP_VERSION_FALLBACK;
    coreState.source = "builtin";
    if (!coreState.releases.some((r) => r.tag === coreState.selected)) {
      coreState.selected = coreState.releases[0].tag;
    }
    coreState.notice = "GitHub 版本列表获取失败，已切换为内置版本列表（仍可正常下载）";
  } finally {
    coreState.loadingReleases = false;
  }
}

/**
 * 初始化（幂等）：注册监听并完成首次平台/版本加载。
 * 重复调用不会重新拉取，避免每次进入页面都闪烁重置。
 * force=true 时强制重新拉取（用于「刷新」）。
 */
export function initCoreDownload(force = false): Promise<void> {
  ensureListener();
  if (initPromise && !force) return initPromise;
  initPromise = (async () => {
    await loadPlatform();
    await loadReleases();
    coreState.ready = true;
  })();
  return initPromise;
}

/** 重新读取已安装核心（下载完成后或其它页面安装后同步） */
export async function refreshInstalledCore() {
  try {
    const p = await detectPlatform();
    coreState.installed = p.installed;
  } catch {
    /* 忽略 */
  }
}

export async function startCoreDownload() {
  if (coreState.downloading) return;
  coreState.downloading = true;
  coreState.error = "";
  coreState.notice = "";
  coreState.progress = {
    stage: "download",
    message: "准备下载...",
    downloaded: 0,
    total: 0,
    percent: 0,
  };
  try {
    const result = await downloadFrp(coreState.selected, coreState.os, coreState.arch);
    coreState.installed = {
      path: result.path,
      version: result.version,
      os: result.os,
      arch: result.arch,
      installedAt: Date.now(),
      size: result.size,
    };
    coreState.notice = `frpc ${result.version} 安装完成`;
    coreState.progress = {
      stage: "done",
      message: coreState.notice,
      downloaded: 1,
      total: 1,
      percent: 100,
    };
    toast.success("核心安装完成", `frpc ${result.version}`);
  } catch (e) {
    const msg = typeof e === "string" ? e : String(e);
    coreState.error = msg;
    coreState.progress = {
      stage: "error",
      message: msg,
      downloaded: 0,
      total: 0,
      percent: 0,
    };
    toast.error("核心下载失败", msg);
  } finally {
    coreState.downloading = false;
  }
}

export async function verifyInstalledCore() {
  if (!coreState.installed || coreState.verifying) return;
  coreState.verifying = true;
  try {
    const v = await verifyCore(coreState.installed.path);
    coreState.notice = `核心可执行，版本 ${v}`;
    coreState.error = "";
    toast.success("核心校验通过", `版本 ${v}`);
  } catch (e) {
    coreState.error = `核心校验失败: ${String(e)}`;
    toast.error("核心校验失败", coreState.error);
  } finally {
    coreState.verifying = false;
  }
}

export async function openCoreDir() {
  try {
    await revealPath(coreState.installed?.path || "");
  } catch (e) {
    coreState.error = String(e);
  }
}

/** 组件卸载时不要调用；监听应常驻整个应用生命周期。 */
export function disposeCoreDownloadListener() {
  unlistenCore?.();
  unlistenCore = undefined;
  listenerRegistered = false;
}
