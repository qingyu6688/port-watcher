export type PortProtocol = 'TCP' | 'UDP';

export interface PortRecord {
  protocol: PortProtocol;
  localAddress: string;
  port: number;
  remoteAddress: string;
  state: string;
  pid: number;
  processName: string;
  processPath: string;
}

export interface ProcessDetail {
  pid: number;
  name: string;
  path: string;
  commandLine: string;
  creationDate: string;
}

export interface WatchedPort {
  id: string;
  port: number;
  protocol: 'ALL' | PortProtocol;
  name: string;
  note: string;
}

export interface AppSettings {
  refreshInterval: number;
  autoRefresh: boolean;
  darkMode: boolean;
  watchedPorts: WatchedPort[];
}

export interface PortStats {
  total: number;
  tcp: number;
  udp: number;
  listening: number;
  processCount: number;
}
