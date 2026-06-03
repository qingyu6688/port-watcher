import { Button, Space, Table, Tag, Tooltip, Typography } from 'antd';
import type { TableProps } from 'antd';
import { Info, SquareX } from 'lucide-react';
import type { PortRecord } from '../types/port';

interface PortTableProps {
  records: PortRecord[];
  loading: boolean;
  onOpenDetail: (record: PortRecord) => void;
  onKill: (record: PortRecord) => void;
}

function getProtocolColor(protocol: PortRecord['protocol']): string {
  return protocol === 'TCP' ? '#155ec9' : '#4da3ff';
}

function getStateColor(state: string): string {
  const normalized = state.toUpperCase();

  if (normalized.includes('LISTENING')) {
    return '#155ec9';
  }

  if (normalized.includes('ESTABLISHED')) {
    return '#1f7aff';
  }

  if (normalized.includes('TIME_WAIT')) {
    return '#4da3ff';
  }

  return 'default';
}

export default function PortTable({ records, loading, onOpenDetail, onKill }: PortTableProps) {
  const columns: TableProps<PortRecord>['columns'] = [
    {
      title: '协议',
      dataIndex: 'protocol',
      width: 82,
      render: (protocol: PortRecord['protocol']) => <Tag color={getProtocolColor(protocol)}>{protocol}</Tag>,
    },
    {
      title: '端口',
      dataIndex: 'port',
      width: 92,
      sorter: (left, right) => left.port - right.port,
      render: (port: number) => <Typography.Text strong>{port}</Typography.Text>,
    },
    {
      title: '本地地址',
      dataIndex: 'localAddress',
      ellipsis: true,
      width: 210,
    },
    {
      title: '状态',
      dataIndex: 'state',
      width: 128,
      render: (state: string) => <Tag color={getStateColor(state)}>{state}</Tag>,
    },
    {
      title: 'PID',
      dataIndex: 'pid',
      width: 100,
      sorter: (left, right) => left.pid - right.pid,
    },
    {
      title: '进程',
      dataIndex: 'processName',
      ellipsis: true,
      width: 180,
      render: (name: string) => name || '未知进程',
    },
    {
      title: '进程路径',
      dataIndex: 'processPath',
      ellipsis: true,
      render: (path: string) => path || '无法读取',
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 112,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看进程详情">
            <Button
              type="text"
              icon={<Info size={16} />}
              onClick={(event) => {
                event.stopPropagation();
                onOpenDetail(record);
              }}
            />
          </Tooltip>
          <Tooltip title="结束进程">
            <Button
              danger
              type="text"
              icon={<SquareX size={16} />}
              disabled={record.pid <= 4}
              onClick={(event) => {
                event.stopPropagation();
                onKill(record);
              }}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <Table<PortRecord>
      columns={columns}
      dataSource={records}
      loading={loading}
      rowKey={(record) =>
        `${record.protocol}-${record.localAddress}-${record.remoteAddress}-${record.state}-${record.pid}`
      }
      size="middle"
      pagination={{ pageSize: 12, showSizeChanger: true }}
      scroll={{ x: 1120 }}
      onRow={(record) => ({
        onClick: () => onOpenDetail(record),
      })}
    />
  );
}
