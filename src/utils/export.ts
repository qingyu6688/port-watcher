import type { PortRecord } from '../types/port';

const CSV_HEADERS = ['协议', '本地地址', '端口', '远程地址', '状态', 'PID', '进程名', '进程路径'];

function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);

  if (!/[",\n\r]/.test(text)) {
    return text;
  }

  return `"${text.replaceAll('"', '""')}"`;
}

export function exportPortsAsJson(records: PortRecord[]): void {
  const content = JSON.stringify(records, null, 2);
  downloadFile('ports.json', content, 'application/json;charset=utf-8');
}

export function exportPortsAsCsv(records: PortRecord[]): void {
  const rows = records.map((record) => [
    record.protocol,
    record.localAddress,
    record.port,
    record.remoteAddress,
    record.state,
    record.pid,
    record.processName,
    record.processPath,
  ]);

  const content = [CSV_HEADERS, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  downloadFile('ports.csv', `\uFEFF${content}`, 'text/csv;charset=utf-8');
}
