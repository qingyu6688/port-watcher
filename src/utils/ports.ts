import type { PortRecord, PortStats } from '../types/port';

const LISTENING_KEYWORDS = ['LISTENING', '监听'];

export function filterPorts(records: PortRecord[], query: string): PortRecord[] {
  const keyword = query.trim().toLowerCase();

  if (!keyword) {
    return records;
  }

  return records.filter((record) => {
    const fields = [
      record.protocol,
      record.localAddress,
      String(record.port),
      record.remoteAddress,
      record.state,
      String(record.pid),
      record.processName,
      record.processPath,
    ];

    return fields.some((field) => field.toLowerCase().includes(keyword));
  });
}

export function getPortStats(records: PortRecord[]): PortStats {
  const processIds = new Set(records.map((record) => record.pid).filter((pid) => pid > 0));

  return {
    total: records.length,
    tcp: records.filter((record) => record.protocol === 'TCP').length,
    udp: records.filter((record) => record.protocol === 'UDP').length,
    listening: records.filter((record) =>
      LISTENING_KEYWORDS.some((keyword) => record.state.toUpperCase().includes(keyword)),
    ).length,
    processCount: processIds.size,
  };
}

export function isWatchedPortOccupied(
  records: PortRecord[],
  port: number,
  protocol: 'ALL' | 'TCP' | 'UDP',
): boolean {
  return records.some((record) => {
    const samePort = record.port === port;
    const sameProtocol = protocol === 'ALL' || record.protocol === protocol;
    return samePort && sameProtocol;
  });
}

export function getPortOwnerText(records: PortRecord[], port: number, protocol: 'ALL' | 'TCP' | 'UDP'): string {
  const match = records.find((record) => {
    const samePort = record.port === port;
    const sameProtocol = protocol === 'ALL' || record.protocol === protocol;
    return samePort && sameProtocol;
  });

  if (!match) {
    return '空闲';
  }

  return `${match.processName || '未知进程'} / PID ${match.pid}`;
}
