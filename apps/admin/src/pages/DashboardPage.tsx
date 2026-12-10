import { CarOutlined, ClockCircleOutlined, PlusOutlined, WarningOutlined } from '@ant-design/icons';
import { ASSET_STATUS, DataState, formatDate, formatDateTime, formatNumber, formatPercent, PageContainer, Section, SHIPMENT_STATUS, useDevice, useTenant, type AssetStatus, type DataStatus } from '@staxi/basis';
import { Badge, Button, Col, Flex, Progress, Row, Statistic, Table, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { MOCK_TODAY, type Shipment } from '../mock/shipments';
import { ServiceError } from '../services/common';
import { dashboardStats, type DashboardStats } from '../services/shipments';
import { CREATE_SHIPMENT } from './ShipmentsPage';

/** 7-day bar chart drawn with flex columns; every bar carries its number and day as text. */
function WeekBars({ days }: { days: DashboardStats['last7Days'] }) {
  const { token } = theme.useToken();
  const max = Math.max(1, ...days.map((d) => d.count));
  const today = dayjs(MOCK_TODAY).format('YYYY-MM-DD');
  return (
    <Flex align="end" gap={8} style={{ height: 180 }} role="list" aria-label="Số chuyến 7 ngày gần nhất">
      {days.map((d) => (
        <Flex key={d.date} vertical align="center" justify="end" style={{ flex: 1, height: '100%', minWidth: 0 }} role="listitem" aria-label={`${formatDate(d.date)}: ${d.count} chuyến`}>
          <Typography.Text style={{ fontSize: 12 }}>{formatNumber(d.count)}</Typography.Text>
          <div
            style={{
              width: '100%',
              maxWidth: 40,
              height: `${(d.count / max) * 120}px`,
              minHeight: 2,
              borderRadius: `${token.borderRadiusSM}px ${token.borderRadiusSM}px 0 0`,
              background: d.date === today ? token.colorPrimary : token.colorPrimaryBorder,
            }}
          />
          <Typography.Text type={d.date === today ? undefined : 'secondary'} strong={d.date === today} style={{ fontSize: 12, marginTop: 4 }}>
            {d.date === today ? 'Hôm nay' : dayjs(d.date).format('DD/MM')}
          </Typography.Text>
        </Flex>
      ))}
    </Flex>
  );
}

function Kpi({ title, value, suffix, icon, hint }: { title: string; value?: string; suffix?: ReactNode; icon: ReactNode; hint?: ReactNode }) {
  const { token } = theme.useToken();
  return (
    <Flex justify="space-between" align="start" gap={8}>
      <div style={{ minWidth: 0 }}>
        <Statistic title={title} value={value} formatter={() => value} suffix={suffix} />
        {hint && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{hint}</Typography.Text>}
      </div>
      <div style={{ fontSize: 20, color: token.colorTextTertiary }}>{icon}</div>
    </Flex>
  );
}

/** DashboardPage: KPI tiles, chart Sections and recent shipments for the current tenant. */
export function DashboardPage() {
  const device = useDevice();
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const { token } = theme.useToken();
  const [stats, setStats] = useState<DashboardStats>();
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    setStatus((s) => (s === 'ready' ? 'refreshing' : 'loading'));
    try {
      const data = await dashboardStats(tenant.id);
      if (n !== seq.current) return;
      setStats(data);
      setStatus('ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id]);
  useEffect(() => { void load(); }, [load]);

  /** Every Section shows the same load state with its own retry. */
  const state = (objectName: string, s: DataStatus = status) => ({ status: s, objectName, error, onRetry: () => void load() });
  const gutter: [number, number] = device.mobile ? [12, 12] : [24, 24];
  const recentStatus: DataStatus = status === 'ready' && stats && !stats.recent.length ? 'empty' : status;

  const tiles = [
    { key: 'today', title: 'Chuyến hôm nay', icon: <CarOutlined />, value: stats && formatNumber(stats.today), hint: stats && `${formatNumber(stats.pending)} chờ xử lý` },
    { key: 'transit', title: 'Đang vận chuyển', icon: <ClockCircleOutlined />, value: stats && formatNumber(stats.inTransit) },
    { key: 'incident', title: 'Sự cố', icon: <WarningOutlined />, value: stats && formatNumber(stats.incidents), hint: stats && (stats.incidents ? 'Cần xử lý' : 'Không có sự cố') },
    { key: 'vehicles', title: 'Xe hoạt động', icon: <CarOutlined />, value: stats && formatNumber(stats.activeVehicles), suffix: stats && `/ ${formatNumber(stats.vehicles)}` },
  ];

  const recentTable = (
    <Table<Shipment>
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={stats?.recent ?? []}
      scroll={{ x: true }}
      onRow={(s) => ({ onClick: () => navigate(`/shipments/${s.id}`), style: { cursor: 'pointer' } })}
      columns={[
        { title: 'Mã chuyến', dataIndex: 'code', render: (code: string, s) => <Link to={`/shipments/${s.id}`} onClick={(e) => e.stopPropagation()}>{code}</Link> },
        { title: 'Khách hàng', dataIndex: 'customerName', ellipsis: true },
        { title: 'Xe', dataIndex: 'plate', render: (p?: string) => p ?? <Typography.Text type="secondary">Chưa gán</Typography.Text> },
        { title: 'Lấy hàng', dataIndex: 'plannedAt', render: (at: string) => formatDateTime(at) },
        { title: 'Trạng thái', dataIndex: 'status', render: (st: Shipment['status']) => <Badge status={SHIPMENT_STATUS[st].badge} text={SHIPMENT_STATUS[st].label} /> },
      ]}
    />
  );
  const recentList = (
    <Flex vertical>
      {(stats?.recent ?? []).map((s, i) => (
        <Flex
          key={s.id}
          role="link"
          tabIndex={0}
          justify="space-between"
          align="center"
          gap={8}
          onClick={() => navigate(`/shipments/${s.id}`)}
          onKeyDown={(e) => e.key === 'Enter' && navigate(`/shipments/${s.id}`)}
          style={{ cursor: 'pointer', padding: '10px 0', borderTop: i ? `1px solid ${token.colorBorderSecondary}` : undefined }}
        >
          <div style={{ minWidth: 0 }}>
            <Typography.Text strong>{s.code}</Typography.Text>
            <Typography.Text type="secondary" ellipsis style={{ display: 'block' }}>{`${s.customerName} · ${formatDateTime(s.plannedAt)}`}</Typography.Text>
          </div>
          <Badge status={SHIPMENT_STATUS[s.status].badge} text={SHIPMENT_STATUS[s.status].label} style={{ flex: 'none' }} />
        </Flex>
      ))}
    </Flex>
  );

  return (
    <PageContainer
      title="Tổng quan"
      subtitle={`${tenant.name} · ${formatDate(MOCK_TODAY)}`}
      breadcrumb={[{ title: 'Trang chủ' }, { title: 'Tổng quan' }]}
      actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/shipments', { state: CREATE_SHIPMENT })}>Tạo chuyến</Button>}
      actionsMobile={<Button type="primary" icon={<PlusOutlined />} aria-label="Tạo chuyến" onClick={() => navigate('/shipments', { state: CREATE_SHIPMENT })} />}
    >
      <Row gutter={gutter}>
        {tiles.map((t) => (
          <Col key={t.key} xs={12} lg={6}>
            <Section style={{ height: '100%' }}>
              <DataState {...state(t.title.toLowerCase())} skeleton={<Flex vertical gap={8}><Typography.Text type="secondary">{t.title}</Typography.Text><div style={{ height: 32 }} /></Flex>}>
                <Kpi title={t.title} value={t.value} suffix={t.suffix} icon={t.icon} hint={t.hint} />
              </DataState>
            </Section>
          </Col>
        ))}
      </Row>
      <Row gutter={gutter}>
        <Col xs={24} xl={12}>
          <Section title="Chuyến 7 ngày" style={{ height: '100%' }}>
            <DataState {...state('số chuyến')}>{stats && <WeekBars days={stats.last7Days} />}</DataState>
          </Section>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Section title="Tỷ lệ giao đúng hạn" style={{ height: '100%' }}>
            <DataState {...state('tỷ lệ giao đúng hạn')}>
              {stats && (
                <Flex vertical align="center" gap={8}>
                  <Progress type="dashboard" percent={Math.round((stats.onTimeRate ?? 0) * 10) / 10} format={() => formatPercent(stats.onTimeRate)} status={stats.onTimeRate !== null && stats.onTimeRate < 80 ? 'exception' : 'normal'} />
                  <Typography.Text type="secondary">{stats.delivered ? `${formatNumber(stats.onTime)}/${formatNumber(stats.delivered)} chuyến giao đúng hạn` : 'Chưa có chuyến đã giao'}</Typography.Text>
                </Flex>
              )}
            </DataState>
          </Section>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Section title="Xe theo trạng thái" style={{ height: '100%' }} extra={<Link to="/catalog/vehicles">Danh mục xe</Link>}>
            <DataState {...state('xe', status === 'ready' && stats && !stats.vehicles ? 'empty' : status)}>
              {stats && (
                <Flex vertical gap={12}>
                  {(Object.keys(ASSET_STATUS) as AssetStatus[]).map((k) => (
                    <div key={k}>
                      <Flex justify="space-between">
                        <Badge status={ASSET_STATUS[k].badge} text={ASSET_STATUS[k].label} />
                        <Typography.Text strong>{formatNumber(stats.vehiclesByStatus[k])}</Typography.Text>
                      </Flex>
                      <Progress percent={stats.vehicles ? (stats.vehiclesByStatus[k] / stats.vehicles) * 100 : 0} showInfo={false} strokeColor={ASSET_STATUS[k].color} size="small" />
                    </div>
                  ))}
                </Flex>
              )}
            </DataState>
          </Section>
        </Col>
      </Row>
      <Section title="Chuyến gần đây" extra={<Link to="/shipments">Xem tất cả</Link>} flush={!device.mobile && recentStatus === 'ready'}>
        <DataState {...state('chuyến hàng', recentStatus)}>{device.mobile ? recentList : recentTable}</DataState>
      </Section>
    </PageContainer>
  );
}
