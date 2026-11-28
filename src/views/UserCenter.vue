<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import Spinner from "../components/Spinner.vue";
import { getAutostart, setAutostart, getAppSettings, saveAppSettings } from "../api";
import { toast } from "../composables/toast";
import type { UserInfo } from "../types";

const props = defineProps<{ user: UserInfo; theme: string }>();
const emit = defineEmits<{
  (e: "update-user", u: UserInfo): void;
  (e: "set-theme", t: string): void;
}>();

const form = ref<UserInfo>({ ...props.user });
const saving = ref(false);
const hasProfile = computed(() => !!(form.value.nickname.trim() || form.value.email.trim()));

const lang = ref(localStorage.getItem("nettool_lang") || "zh-CN");
const autoStart = ref(false);
const trayMode = ref(false);
const prefBusy = ref("");

async function saveProfile() {
  saving.value = true;
  emit("update-user", { ...form.value });
  // 仅做一次短暂的保存反馈，数据仍然保存在本地 localStorage
  window.setTimeout(() => (saving.value = false), 500);
}

function setTheme(t: string) {
  emit("set-theme", t);
}
function setLang(l: string) {
  lang.value = l;
  localStorage.setItem("nettool_lang", l);
}

/** 开机自启：写系统注册表，与「设置 → 启动与关闭」同一份配置 */
async function toggleAutoStart() {
  if (prefBusy.value) return;
  prefBusy.value = "autostart";
  try {
    const next = !autoStart.value;
    const msg = await setAutostart(next);
    autoStart.value = await getAutostart();
    toast.success(msg || (autoStart.value ? "已开启开机自启动" : "已关闭开机自启动"));
  } catch (e) {
    toast.error("设置开机自启动失败", String(e));
  } finally {
    prefBusy.value = "";
  }
}

/** 最小化到托盘：等价于把关闭行为设为「后台运行」/「每次询问」 */
async function toggleTray() {
  if (prefBusy.value) return;
  prefBusy.value = "tray";
  try {
    const settings = await getAppSettings();
    const next = !trayMode.value;
    const saved = await saveAppSettings({
      ...settings,
      closeBehavior: next ? "tray" : "ask",
    });
    trayMode.value = saved.closeBehavior === "tray";
    toast.success(next ? "关闭窗口时将后台运行" : "关闭窗口时将询问");
  } catch (e) {
    toast.error("设置后台运行失败", String(e));
  } finally {
    prefBusy.value = "";
  }
}

onMounted(async () => {
  try {
    autoStart.value = await getAutostart();
  } catch {
    /* 非 Windows 或读取失败时保持关闭态 */
  }
  try {
    const settings = await getAppSettings();
    trayMode.value = settings.closeBehavior === "tray";
  } catch {
    /* 忽略 */
  }
});
</script>

<template>
  <div class="user-center">
    <div class="page-header">
      <h2>用户中心</h2>
      <p class="muted small">账号信息与偏好设置</p>
    </div>

    <div class="profile-card card">
      <div
        class="avatar"
        :style="{ background: form.avatar || 'linear-gradient(135deg,#4f8cff,#34d399)' }"
      >
        {{ (form.nickname || "?").slice(0, 1).toUpperCase() }}
      </div>
      <div class="profile-info">
        <div class="nickname">{{ form.nickname || "未填写昵称" }}</div>
        <div class="muted small">{{ form.email || "这是本地资料，不会上传到任何服务器" }}</div>
      </div>
      <span
        v-if="form.plan"
        class="badge"
        style="background: rgba(52,211,153,.15); color: #34d399"
      >
        {{ form.plan }}
      </span>
      <span v-else class="badge badge-empty">本地</span>
    </div>

    <div class="columns">
      <!-- 账号信息 -->
      <div class="card">
        <h3 class="section-title">账号信息</h3>
        <div class="form-grid">
          <div class="field">
            <label>昵称</label>
            <input class="input" v-model="form.nickname" />
          </div>
          <div class="field">
            <label>邮箱</label>
            <input class="input" v-model="form.email" />
          </div>
          <div class="field">
            <label>订阅套餐</label>
            <input class="input" v-model="form.plan" placeholder="可选" />
          </div>
          <div class="field">
            <label>到期时间</label>
            <input class="input" v-model="form.expireAt" placeholder="可选" />
          </div>
        </div>
        <div class="mt-4 flex items-center gap-3">
          <button class="btn btn-primary" :disabled="saving" @click="saveProfile">
            <Spinner v-if="saving" :size="13" :width="2" />
            {{ saving ? "已保存" : "保存资料" }}
          </button>
          <span v-if="!hasProfile" class="muted small">填写昵称后，头像与资料卡会自动更新</span>
        </div>
        <div class="usage mt-6">
          <div class="flex justify-between small">
            <span class="muted">带宽限制</span>
            <span>{{ form.bandwidth || "未设置" }}</span>
          </div>
          <p class="muted small usage-note">
            带宽与套餐信息由 FRP 服务商提供；这里只保存本地展示资料，不参与连接鉴权。
          </p>
        </div>
      </div>

      <!-- 偏好设置 -->
      <div class="card">
        <h3 class="section-title">偏好设置</h3>
        <div class="pref-list">
          <div class="pref-item">
            <div>
              <div class="pref-label">主题</div>
              <div class="muted small">选择界面主题</div>
            </div>
            <div class="flex gap-2">
              <button class="btn" :class="theme === 'dark' ? 'btn-primary' : 'btn-ghost'" @click="setTheme('dark')">
                深色
              </button>
              <button class="btn" :class="theme === 'light' ? 'btn-primary' : 'btn-ghost'" @click="setTheme('light')">
                浅色
              </button>
            </div>
          </div>
          <div class="pref-item">
            <div>
              <div class="pref-label">语言</div>
              <div class="muted small">暂仅支持简体中文</div>
            </div>
            <select
              class="select"
              style="width: 140px"
              disabled
              @change="setLang(($event.target as HTMLSelectElement).value)"
            >
              <option value="zh-CN" :selected="lang === 'zh-CN'">简体中文</option>
              <option value="en-US" :selected="lang === 'en-US'">English（未支持）</option>
            </select>
          </div>
          <div class="pref-item">
            <div>
              <div class="pref-label">开机自启动</div>
              <div class="muted small">系统启动时自动运行（写入系统注册表）</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="autoStart"
                :disabled="prefBusy === 'autostart'"
                @change="toggleAutoStart"
              />
              <span class="slider"></span>
            </label>
          </div>
          <div class="pref-item">
            <div>
              <div class="pref-label">最小化到托盘</div>
              <div class="muted small">关闭窗口时隐藏到托盘，隧道继续运行</div>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="trayMode"
                :disabled="prefBusy === 'tray'"
                @change="toggleTray"
              />
              <span class="slider"></span>
            </label>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.user-center {
  animation: fadeUp 0.4s ease;
}
.page-header h2 {
  font-size: 20px;
  font-weight: 700;
}
.profile-card {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 20px;
  margin-bottom: 16px;
}
.avatar {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
}
.nickname {
  font-size: 18px;
  font-weight: 700;
}
.profile-info {
  flex: 1;
  min-width: 0;
}
.badge-empty {
  background: var(--bg-hover);
  color: var(--text-muted);
}
.usage-note {
  line-height: 1.7;
  margin-top: 6px;
}
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}
.section-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
}
.usage .progress-bar {
  height: 8px;
  background: var(--bg-elevated);
  border-radius: 4px;
  overflow: hidden;
}
.usage .progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--primary), var(--success));
  border-radius: 4px;
}
.pref-list {
  display: flex;
  flex-direction: column;
}
.pref-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
}
.pref-item:last-child {
  border-bottom: none;
}
.pref-label {
  font-weight: 500;
}
.switch {
  position: relative;
  display: inline-block;
  width: 42px;
  height: 24px;
  cursor: pointer;
}
.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}
.slider {
  position: absolute;
  inset: 0;
  background: var(--border);
  border-radius: 24px;
  transition: 0.3s;
}
.slider::before {
  content: "";
  position: absolute;
  width: 18px;
  height: 18px;
  left: 3px;
  top: 3px;
  background: #fff;
  border-radius: 50%;
  transition: 0.3s;
}
.switch input:checked + .slider {
  background: var(--primary);
}
.switch input:checked + .slider::before {
  transform: translateX(18px);
}
@keyframes fadeUp {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
