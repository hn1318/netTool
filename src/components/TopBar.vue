<script setup lang="ts">
import { computed } from "vue";

export interface TopBarAction {
  id: string;
  label: string;
  icon: string;
  tone?: "primary" | "danger" | "ghost";
  disabled?: boolean;
  active?: boolean;
  title?: string;
}

const props = defineProps<{
  title: string;
  subtitle?: string;
  actions: TopBarAction[];
  theme: string;
  running?: boolean;
  busy?: boolean;
  /** 核心下载进行中（跨页面常驻显示） */
  downloading?: boolean;
  downloadPercent?: number;
}>();

const emit = defineEmits<{
  (e: "action", id: string): void;
}>();

const themeIcon = computed(() =>
  props.theme === "dark"
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
);
</script>

<template>
  <header class="topbar">
    <div class="topbar-lead">
      <div class="lead-mark" :class="{ on: running }">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="5" cy="12" r="2.2" />
          <circle cx="19" cy="12" r="2.2" />
          <path d="M7.2 12h9.6" />
          <path d="M14.4 9.6 16.8 12l-2.4 2.4" />
        </svg>
      </div>
      <div class="lead-text">
        <span class="lead-title">{{ title }}</span>
        <span v-if="subtitle" class="lead-sub">{{ subtitle }}</span>
      </div>
    </div>

    <div class="topbar-status" :class="running ? 'on' : 'off'">
      <span class="dot"></span>
      {{ running ? "已连接" : "未连接" }}
    </div>

    <div class="topbar-actions">
      <button
        v-if="downloading"
        class="dl-chip"
        title="正在下载 frpc 核心，点击查看"
        @click="emit('action', 'download')"
      >
        <span class="dl-spin">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M21 12a9 9 0 1 1-6.22-8.56" />
          </svg>
        </span>
        核心下载中<span v-if="downloadPercent"> {{ downloadPercent }}%</span>
      </button>

      <button
        v-for="a in actions"
        :key="a.id"
        class="tb-btn"
        :class="[a.tone || 'ghost', { active: a.active, busy: a.id === 'connect' && busy }]"
        :disabled="a.disabled"
        :title="a.title || a.label"
        @click="emit('action', a.id)"
      >
        <span class="tb-icon" v-html="a.icon"></span>
        <span class="tb-label">{{ a.label }}</span>
      </button>

      <div class="tb-sep"></div>

      <button class="tb-btn ghost icon-only" :title="theme === 'dark' ? '切换为亮色' : '切换为暗色'" @click="emit('action', 'theme')">
        <span class="tb-icon" v-html="themeIcon"></span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px 0 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  -webkit-app-region: drag;
}
.topbar-lead {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.lead-mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--primary-soft);
  color: var(--primary);
  transition: all var(--transition);
}
.lead-mark.on {
  background: rgba(63, 191, 143, 0.14);
  color: var(--success);
}
.lead-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.25;
}
.lead-title {
  font-size: 14.5px;
  font-weight: 650;
  white-space: nowrap;
}
.lead-sub {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.topbar-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  -webkit-app-region: no-drag;
}
.topbar-status .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.topbar-status.on {
  background: rgba(63, 191, 143, 0.12);
  color: var(--success);
}
.topbar-status.on .dot {
  background: var(--success);
  box-shadow: 0 0 8px var(--success);
  animation: softPulse 1.8s ease-in-out infinite;
}
.topbar-status.off {
  background: var(--bg-hover);
  color: var(--text-muted);
}
.topbar-status.off .dot {
  background: var(--text-muted);
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  -webkit-app-region: no-drag;
}
.tb-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: 1px solid transparent;
  transition: all var(--transition);
  white-space: nowrap;
}
.tb-btn .tb-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.tb-btn .tb-icon :deep(svg) {
  width: 16px;
  height: 16px;
}
.tb-btn:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--text);
  border-color: var(--border);
}
.tb-btn.active {
  background: var(--primary-soft);
  color: var(--primary);
  border-color: transparent;
}
.tb-btn.primary {
  background: var(--primary);
  color: #fff;
}
.tb-btn.primary:hover:not(:disabled) {
  background: var(--primary-hover);
}
.tb-btn.danger {
  background: rgba(240, 113, 120, 0.12);
  color: var(--danger);
  border-color: rgba(240, 113, 120, 0.25);
}
.tb-btn.danger:hover:not(:disabled) {
  background: rgba(240, 113, 120, 0.2);
}
.tb-btn.icon-only {
  width: 32px;
  padding: 0;
  justify-content: center;
}
.tb-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.tb-btn.busy .tb-icon {
  animation: spin 0.8s linear infinite;
}
.tb-sep {
  width: 1px;
  height: 20px;
  background: var(--border);
  margin: 0 4px;
}
.dl-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary);
  background: var(--primary-soft);
  border: 1px solid transparent;
  transition: all var(--transition);
  margin-right: 2px;
}
.dl-chip:hover {
  border-color: var(--primary);
}
.dl-spin {
  display: inline-flex;
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes softPulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
@media (max-width: 820px) {
  .tb-label {
    display: none;
  }
  .tb-btn {
    padding: 0 8px;
  }
}
</style>
