import { describe, expect, it } from 'vitest';
import type { PortRecord } from '../src/types/port';
import { filterPorts, getPortOwnerText, getPortStats, isWatchedPortOccupied } from '../src/utils/ports';

const records: PortRecord[] = [
  {
    protocol: 'TCP',
    localAddress: '127.0.0.1:1420',
    port: 1420,
    remoteAddress: '0.0.0.0:0',
    state: 'LISTENING',
    pid: 1001,
    processName: 'vite.exe',
    processPath: 'F:\\app\\vite.exe',
  },
  {
    protocol: 'UDP',
    localAddress: '0.0.0.0:5353',
    port: 5353,
    remoteAddress: '*:*',
    state: 'LISTENING',
    pid: 1002,
    processName: 'dns.exe',
    processPath: 'C:\\Windows\\dns.exe',
  },
];

describe('端口工具函数', () => {
  it('按端口和进程名过滤端口记录', () => {
    expect(filterPorts(records, '1420')).toHaveLength(1);
    expect(filterPorts(records, 'vite')).toHaveLength(1);
    expect(filterPorts(records, 'not-found')).toHaveLength(0);
  });

  it('统计协议和进程数量', () => {
    expect(getPortStats(records)).toEqual({
      total: 2,
      tcp: 1,
      udp: 1,
      listening: 2,
      processCount: 2,
    });
  });

  it('判断关注端口占用状态', () => {
    expect(isWatchedPortOccupied(records, 1420, 'TCP')).toBe(true);
    expect(isWatchedPortOccupied(records, 1420, 'UDP')).toBe(false);
    expect(isWatchedPortOccupied(records, 5353, 'ALL')).toBe(true);
  });

  it('返回端口占用进程描述', () => {
    expect(getPortOwnerText(records, 1420, 'TCP')).toBe('vite.exe / PID 1001');
    expect(getPortOwnerText(records, 8080, 'TCP')).toBe('空闲');
  });
});
