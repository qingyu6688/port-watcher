import {
  Button,
  ConfigProvider,
  Empty,
  Form,
  Input,
  InputNumber,
  Layout,
  Menu,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message,
  theme,
} from 'antd';
import type { MenuProps, TableProps } from 'antd';
import {
  Bell,
  Download,
  FileJson,
  Gauge,
  MonitorCog,
  Network,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  SquareX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultSettings, killProcess, readSettings, saveSettings, scanPorts } from './api/ports';
import PortChart from './components/PortChart';
import PortTable from './components/PortTable';
import ProcessDrawer from './components/ProcessDrawer';
import type { AppSettings, PortRecord, WatchedPort } from './types/port';
import { exportPortsAsCsv, exportPortsAsJson } from './utils/export';
import { filterPorts, getPortOwnerText, getPortStats, isWatchedPortOccupied } from './utils/ports';

const { Header, Sider, Content } = Layout;

const REFRESH_OPTIONS = [3, 5, 10, 30];

type PageKey = 'monitor' | 'watched' | 'settings';

const BLUE_BRIGHT = '#4da3ff';
const BLUE_MID = '#1f7aff';
const BLUE_DEEP = '#155ec9';

interface WatchFormValues {
  port: number;
  protocol: WatchedPort['protocol'];
  name: string;
  note?: string;
}

function getErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function createWatchedSnapshot(records: PortRecord[], watchedPorts: WatchedPort[]): Map<string, string> {
  const snapshot = new Map<string, string>();

  watchedPorts.forEach((watchedPort) => {
    snapshot.set(
      watchedPort.id,
      getPortOwnerText(records, watchedPort.port, watchedPort.protocol),
    );
  });

  return snapshot;
}

function MetricPanel({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'blue' | 'teal' | 'orange' | 'purple';
}) {
  return (
    <div className={`metricPanel metricPanel-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState<PageKey>('monitor');
  const [ports, setPorts] = useState<PortRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [selectedRecord, setSelectedRecord] = useState<PortRecord | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [watchForm] = Form.useForm<WatchFormValues>();
  const watchedSnapshotRef = useRef<Map<string, string>>(new Map());

  const stats = useMemo(() => getPortStats(ports), [ports]);
  const filteredPorts = useMemo(() => filterPorts(ports, query), [ports, query]);

  const refreshPorts = useCallback(
    async (showTip = false): Promise<void> => {
      setLoading(true);

      try {
        const result = await scanPorts();
        const nextSnapshot = createWatchedSnapshot(result, settings.watchedPorts);

        nextSnapshot.forEach((ownerText, id) => {
          const previous = watchedSnapshotRef.current.get(id);
          const watchedPort = settings.watchedPorts.find((item) => item.id === id);

          if (previous && previous !== ownerText && watchedPort) {
            message.info(`${watchedPort.name || watchedPort.port} 状态变化：${ownerText}`);
          }
        });

        watchedSnapshotRef.current = nextSnapshot;
        setPorts(result);

        if (showTip) {
          message.success('端口列表已刷新');
        }
      } catch (error) {
        message.error(`端口扫描失败：${getErrorText(error)}`);
      } finally {
        setLoading(false);
      }
    },
    [settings.watchedPorts],
  );

  useEffect(() => {
    async function loadSettings(): Promise<void> {
      try {
        const result = await readSettings();
        setSettings(result);
      } catch (error) {
        message.warning(`读取设置失败，已使用默认设置：${getErrorText(error)}`);
      }
    }

    void loadSettings();
  }, []);

  useEffect(() => {
    void refreshPorts();
  }, [refreshPorts]);

  useEffect(() => {
    if (!settings.autoRefresh) {
      return;
    }

    const timer = window.setInterval(() => {
      void refreshPorts();
    }, settings.refreshInterval * 1000);

    return () => window.clearInterval(timer);
  }, [refreshPorts, settings.autoRefresh, settings.refreshInterval]);

  async function updateSettings(nextSettings: AppSettings, tip = '设置已保存'): Promise<void> {
    setSettings(nextSettings);

    try {
      await saveSettings(nextSettings);
      message.success(tip);
    } catch (error) {
      message.error(`保存设置失败：${getErrorText(error)}`);
    }
  }

  function openDetail(record: PortRecord): void {
    setSelectedRecord(record);
    setDrawerOpen(true);
  }

  function confirmKill(record: PortRecord): void {
    Modal.confirm({
      title: '确认结束进程',
      content: `将结束 ${record.processName || '未知进程'}，PID：${record.pid}。如果这是数据库、编辑器或系统服务，可能会造成数据丢失。`,
      okText: '结束进程',
      cancelText: '取消',
      okButtonProps: { danger: true },
      icon: <ShieldAlert color="#ff4d4f" />,
      async onOk() {
        try {
          await killProcess(record.pid);
          message.success(`已结束 PID ${record.pid}`);
          await refreshPorts();
        } catch (error) {
          message.error(`结束进程失败：${getErrorText(error)}`);
        }
      },
    });
  }

  async function handleAddWatchedPort(values: WatchFormValues): Promise<void> {
    const nextWatchedPort: WatchedPort = {
      id: `${values.protocol}-${values.port}-${Date.now()}`,
      port: values.port,
      protocol: values.protocol,
      name: values.name.trim(),
      note: values.note?.trim() ?? '',
    };

    await updateSettings(
      {
        ...settings,
        watchedPorts: [...settings.watchedPorts, nextWatchedPort],
      },
      '关注端口已添加',
    );
    watchForm.resetFields();
  }

  async function handleRemoveWatchedPort(id: string): Promise<void> {
    await updateSettings(
      {
        ...settings,
        watchedPorts: settings.watchedPorts.filter((item) => item.id !== id),
      },
      '关注端口已移除',
    );
  }

  const menuItems: MenuProps['items'] = [
    { key: 'monitor', icon: <Network size={17} />, label: '端口监控' },
    { key: 'watched', icon: <Bell size={17} />, label: '关注端口' },
    { key: 'settings', icon: <Settings size={17} />, label: '设置' },
  ];

  const watchedColumns: TableProps<WatchedPort>['columns'] = [
    {
      title: '名称',
      dataIndex: 'name',
      render: (name: string, record) => name || `端口 ${record.port}`,
    },
    {
      title: '协议',
      dataIndex: 'protocol',
      width: 96,
      render: (protocol: WatchedPort['protocol']) => <Tag color={protocol === 'ALL' ? 'default' : 'blue'}>{protocol}</Tag>,
    },
    {
      title: '端口',
      dataIndex: 'port',
      width: 100,
    },
    {
      title: '当前状态',
      width: 220,
      render: (_, record) => {
        const occupied = isWatchedPortOccupied(ports, record.port, record.protocol);
        return <Tag color={occupied ? 'red' : 'green'}>{getPortOwnerText(ports, record.port, record.protocol)}</Tag>;
      },
    },
    {
      title: '备注',
      dataIndex: 'note',
      ellipsis: true,
      render: (note: string) => note || '无',
    },
    {
      title: '操作',
      width: 96,
      render: (_, record) => (
        <Button danger type="text" icon={<SquareX size={16} />} onClick={() => void handleRemoveWatchedPort(record.id)}>
          移除
        </Button>
      ),
    },
  ];

  const renderMonitorPage = (): React.ReactNode => (
    <Space direction="vertical" size={18} className="pageStack">
      <div className="toolbar">
        <Input
          size="large"
          allowClear
          prefix={<Search size={17} />}
          placeholder="搜索端口、PID、进程名、协议或状态"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Space>
          <Button icon={<RefreshCw size={16} />} onClick={() => void refreshPorts(true)} loading={loading}>
            刷新
          </Button>
          <Button icon={<FileJson size={16} />} onClick={() => exportPortsAsJson(filteredPorts)}>
            JSON
          </Button>
          <Button icon={<Download size={16} />} onClick={() => exportPortsAsCsv(filteredPorts)}>
            CSV
          </Button>
        </Space>
      </div>

      <div className="dashboardGrid">
        <div className="metricGrid">
          <MetricPanel label="端口记录" value={stats.total} tone="blue" />
          <MetricPanel label="TCP" value={stats.tcp} tone="teal" />
          <MetricPanel label="UDP" value={stats.udp} tone="orange" />
          <MetricPanel label="进程数" value={stats.processCount} tone="purple" />
        </div>
        <div className="chartPanel">
          <div className="panelTitle">
            <Gauge size={17} />
            <span>端口分布</span>
          </div>
          <PortChart records={ports} />
        </div>
      </div>

      <PortTable records={filteredPorts} loading={loading} onOpenDetail={openDetail} onKill={confirmKill} />
    </Space>
  );

  const renderWatchedPage = (): React.ReactNode => (
    <Space direction="vertical" size={18} className="pageStack">
      <div className="sectionHeader">
        <div>
          <Typography.Title level={4}>关注端口</Typography.Title>
          <Typography.Text type="secondary">常用端口发生占用变化时会在页面内提醒。</Typography.Text>
        </div>
      </div>

      <div className="formPanel">
        <Form<WatchFormValues>
          form={watchForm}
          layout="inline"
          initialValues={{ protocol: 'TCP' }}
          onFinish={(values) => void handleAddWatchedPort(values)}
        >
          <Form.Item name="name" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="名称，例如 MySQL" />
          </Form.Item>
          <Form.Item name="protocol" rules={[{ required: true, message: '请选择协议' }]}>
            <Select className="protocolSelect" options={[{ value: 'TCP' }, { value: 'UDP' }, { value: 'ALL' }]} />
          </Form.Item>
          <Form.Item name="port" rules={[{ required: true, message: '请输入端口' }]}>
            <InputNumber min={1} max={65535} placeholder="端口" />
          </Form.Item>
          <Form.Item name="note">
            <Input className="noteInput" placeholder="备注" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit">
              添加关注
            </Button>
          </Form.Item>
        </Form>
      </div>

      {settings.watchedPorts.length ? (
        <Table<WatchedPort>
          rowKey="id"
          columns={watchedColumns}
          dataSource={settings.watchedPorts}
          pagination={false}
        />
      ) : (
        <Empty description="还没有关注端口" />
      )}
    </Space>
  );

  const renderSettingsPage = (): React.ReactNode => (
    <Space direction="vertical" size={18} className="pageStack settingsPage">
      <div className="sectionHeader">
        <div>
          <Typography.Title level={4}>设置</Typography.Title>
          <Typography.Text type="secondary">调整刷新频率、自动刷新和界面主题。</Typography.Text>
        </div>
      </div>

      <div className="settingsPanel">
        <div className="settingRow">
          <div>
            <Typography.Text strong>自动刷新</Typography.Text>
            <Typography.Text type="secondary">开启后按设定间隔重新扫描端口。</Typography.Text>
          </div>
          <Switch
            checked={settings.autoRefresh}
            onChange={(checked) => void updateSettings({ ...settings, autoRefresh: checked })}
          />
        </div>
        <div className="settingRow">
          <div>
            <Typography.Text strong>刷新间隔</Typography.Text>
            <Typography.Text type="secondary">间隔过短会增加系统命令调用频率。</Typography.Text>
          </div>
          <Select
            value={settings.refreshInterval}
            className="intervalSelect"
            options={REFRESH_OPTIONS.map((value) => ({ value, label: `${value} 秒` }))}
            onChange={(value) => void updateSettings({ ...settings, refreshInterval: value })}
          />
        </div>
        <div className="settingRow">
          <div>
            <Typography.Text strong>蓝色高亮</Typography.Text>
            <Typography.Text type="secondary">提高蓝色高亮强度，适合快速扫视端口状态。</Typography.Text>
          </div>
          <Switch
            checked={settings.darkMode}
            onChange={(checked) => void updateSettings({ ...settings, darkMode: checked })}
          />
        </div>
      </div>
    </Space>
  );

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.defaultAlgorithm,
        token: {
          colorPrimary: BLUE_MID,
          colorInfo: BLUE_BRIGHT,
          colorSuccess: BLUE_DEEP,
          colorLink: BLUE_MID,
          colorBorder: '#b8d8ff',
          colorBgLayout: '#f4f8ff',
          colorBgContainer: '#ffffff',
          borderRadius: 6,
          fontFamily:
            'Microsoft YaHei, Segoe UI, system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        },
      }}
    >
      <Layout className={`appShell ${settings.darkMode ? 'appShellDark' : ''}`}>
        <Sider width={236} className="appSider">
          <div className="brand">
            <MonitorCog size={28} />
            <div>
              <strong>端口监听工具</strong>
              <span>Port Watcher</span>
            </div>
          </div>
          <Menu
            mode="inline"
            selectedKeys={[activePage]}
            items={menuItems}
            onClick={({ key }) => setActivePage(key as PageKey)}
          />
        </Sider>
        <Layout>
          <Header className="appHeader">
            <div>
              <Typography.Title level={3}>
                {activePage === 'monitor' ? '端口监控' : activePage === 'watched' ? '关注端口' : '设置'}
              </Typography.Title>
              <Typography.Text type="secondary">
                {settings.autoRefresh ? `自动刷新：${settings.refreshInterval} 秒` : '自动刷新已关闭'}
              </Typography.Text>
            </div>
          </Header>
          <Content className="appContent">
            {activePage === 'monitor' ? renderMonitorPage() : null}
            {activePage === 'watched' ? renderWatchedPage() : null}
            {activePage === 'settings' ? renderSettingsPage() : null}
          </Content>
        </Layout>
      </Layout>

      <ProcessDrawer
        open={drawerOpen}
        record={selectedRecord}
        onClose={() => setDrawerOpen(false)}
        onKill={confirmKill}
      />
    </ConfigProvider>
  );
}
