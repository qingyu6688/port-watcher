import { invoke } from '@tauri-apps/api/core';
import type { AppSettings, PortRecord, ProcessDetail } from '../types/port';

const SETTINGS_KEY = 'port-watcher-settings';

const mockPorts: PortRecord[] = [
  {
    protocol: 'TCP',
    localAddress: '127.0.0.1:1420',
    port: 1420,
    remoteAddress: '0.0.0.0:0',
    state: 'LISTENING',
    pid: 2408,
    processName: 'vite.exe',
    processPath: 'F:\\桌面\\监听端口工具\\node_modules\\.bin\\vite.exe',
  },
  {
    protocol: 'TCP',
    localAddress: '0.0.0.0:3306',
    port: 3306,
    remoteAddress: '0.0.0.0:0',
    state: 'LISTENING',
    pid: 3316,
    processName: 'mysqld.exe',
    processPath: 'C:\\Program Files\\MySQL\\MySQL Server\\bin\\mysqld.exe',
  },
  {
    protocol: 'UDP',
    localAddress: '0.0.0.0:5353',
    port: 5353,
    remoteAddress: '*:*',
    state: 'LISTENING',
    pid: 1564,
    processName: 'mDNSResponder.exe',
    processPath: 'C:\\Program Files\\Bonjour\\mDNSResponder.exe',
  },
];

export const defaultSettings: AppSettings = {
  refreshInterval: 5,
  autoRefresh: true,
  darkMode: false,
  watchedPorts: [
    {
      id: 'dev-vite',
      port: 1420,
      protocol: 'TCP',
      name: '前端开发服务',
      note: 'Vite 本地调试端口',
    },
    {
      id: 'mysql',
      port: 3306,
      protocol: 'TCP',
      name: 'MySQL',
      note: '数据库默认端口',
    },
  ],
};

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export async function scanPorts(): Promise<PortRecord[]> {
  if (!isTauriRuntime()) {
    return mockPorts;
  }

  return invoke<PortRecord[]>('scan_ports');
}

export async function getProcessDetail(pid: number): Promise<ProcessDetail> {
  if (!isTauriRuntime()) {
    const match = mockPorts.find((port) => port.pid === pid);

    return {
      pid,
      name: match?.processName ?? '未知进程',
      path: match?.processPath ?? '',
      commandLine: match?.processPath ?? '',
      creationDate: '浏览器预览模式不读取真实进程',
    };
  }

  return invoke<ProcessDetail>('get_process_detail', { pid });
}

export async function killProcess(pid: number): Promise<void> {
  if (!isTauriRuntime()) {
    void pid;
    return;
  }

  await invoke<void>('kill_process', { pid });
}

export async function readSettings(): Promise<AppSettings> {
  if (!isTauriRuntime()) {
    const cached = localStorage.getItem(SETTINGS_KEY);

    if (!cached) {
      return defaultSettings;
    }

    try {
      return { ...defaultSettings, ...JSON.parse(cached) } as AppSettings;
    } catch {
      return defaultSettings;
    }
  }

  return invoke<AppSettings>('read_settings');
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (!isTauriRuntime()) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return;
  }

  await invoke<void>('save_settings', { settings });
}
