import { Alert, Button, Descriptions, Drawer, Skeleton, Space, Typography } from 'antd';
import { SquareX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getProcessDetail } from '../api/ports';
import type { PortRecord, ProcessDetail } from '../types/port';

interface ProcessDrawerProps {
  open: boolean;
  record?: PortRecord;
  onClose: () => void;
  onKill: (record: PortRecord) => void;
}

function getErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function ProcessDrawer({ open, record, onClose, onKill }: ProcessDrawerProps) {
  const [detail, setDetail] = useState<ProcessDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pid = record?.pid;

  useEffect(() => {
    if (!open || !pid) {
      return;
    }

    let cancelled = false;
    const currentPid = pid;

    async function loadDetail(): Promise<void> {
      setLoading(true);
      setError('');

      try {
        const result = await getProcessDetail(currentPid);

        if (!cancelled) {
          setDetail(result);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(getErrorText(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [open, pid]);

  return (
    <Drawer
      title="进程详情"
      width={520}
      open={open}
      onClose={onClose}
      extra={
        record ? (
          <Button
            danger
            icon={<SquareX size={16} />}
            disabled={record.pid <= 4}
            onClick={() => onKill(record)}
          >
            结束进程
          </Button>
        ) : null
      }
    >
      {!record ? (
        <Alert type="info" message="请选择一条端口记录" showIcon />
      ) : (
        <Space direction="vertical" size={18} className="drawerStack">
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="协议">{record.protocol}</Descriptions.Item>
            <Descriptions.Item label="端口">{record.port}</Descriptions.Item>
            <Descriptions.Item label="本地地址">{record.localAddress}</Descriptions.Item>
            <Descriptions.Item label="远程地址">{record.remoteAddress}</Descriptions.Item>
            <Descriptions.Item label="状态">{record.state}</Descriptions.Item>
          </Descriptions>

          {loading ? <Skeleton active paragraph={{ rows: 6 }} /> : null}

          {error ? <Alert type="warning" message="进程详情读取失败" description={error} showIcon /> : null}

          {detail ? (
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="PID">{detail.pid}</Descriptions.Item>
              <Descriptions.Item label="进程名">{detail.name || '未知进程'}</Descriptions.Item>
              <Descriptions.Item label="路径">
                <Typography.Text copyable ellipsis>
                  {detail.path || '无法读取'}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="启动时间">{detail.creationDate || '无法读取'}</Descriptions.Item>
              <Descriptions.Item label="命令行">
                <Typography.Paragraph copyable className="commandLine">
                  {detail.commandLine || '无法读取'}
                </Typography.Paragraph>
              </Descriptions.Item>
            </Descriptions>
          ) : null}
        </Space>
      )}
    </Drawer>
  );
}
