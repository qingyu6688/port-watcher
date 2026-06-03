import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import type { PortRecord } from '../types/port';

interface PortChartProps {
  records: PortRecord[];
}

export default function PortChart({ records }: PortChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    chartRef.current?.dispose();
    chartRef.current = echarts.init(containerRef.current);

    const resize = (): void => {
      chartRef.current?.resize();
    };

    window.addEventListener('resize', resize);

    return () => {
      window.removeEventListener('resize', resize);
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const tcpCount = records.filter((record) => record.protocol === 'TCP').length;
    const udpCount = records.filter((record) => record.protocol === 'UDP').length;
    const listeningCount = records.filter((record) => record.state.toUpperCase().includes('LISTENING')).length;

    chartRef.current?.setOption({
      color: ['#4da3ff', '#1f7aff', '#155ec9'],
      tooltip: {
        trigger: 'item',
      },
      legend: {
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
      },
      series: [
        {
          name: '端口分布',
          type: 'pie',
          radius: ['52%', '72%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          label: {
            formatter: '{b}: {c}',
          },
          data: [
            { value: tcpCount, name: 'TCP' },
            { value: udpCount, name: 'UDP' },
            { value: listeningCount, name: '监听中' },
          ],
        },
      ],
    });
  }, [records]);

  return <div ref={containerRef} className="portChart" />;
}
