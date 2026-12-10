import { HistoryOutlined, PhoneOutlined, SearchOutlined } from '@ant-design/icons';
import { DataState, formatTime, LIVE_STATUS, MapView, PageContainer, Section, useDevice, useTenant, type DataStatus, type LiveStatus } from '@staxi/basis';
import { Badge, Button, Descriptions, Divider, Flex, Input, Select, theme, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { LivePosition } from '../mock/vehicles';
import { livePositions } from '../services/vehicles';

/** TrackingPage template: full-bleed map with floating list/detail Sections (bottom sheet on mobile). */
export function TrackingPage() {
  const device = useDevice();
  const { token } = theme.useToken();
  const { tenant } = useTenant();
  const [positions, setPositions] = useState<LivePosition[]>([]);
  const [status, setStatus] = useState<DataStatus>('loading');
  const [filter, setFilter] = useState<LiveStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [listMode, setListMode] = useState(false);

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    livePositions(tenant.id).then((p) => {
      if (!alive) return;
      setPositions(p);
      setSelectedId(p[0]?.id);
      setStatus(p.length ? 'ready' : 'empty');
    });
    return () => { alive = false; };
  }, [tenant.id]);

  const shown = useMemo(
    () => positions.filter((p) => (filter === 'all' || p.status === filter) && (!search || p.plate.toLowerCase().includes(search.toLowerCase()) || (p.driver ?? '').toLowerCase().includes(search.toLowerCase()))),
    [positions, filter, search],
  );
  const current = positions.find((p) => p.id === selectedId);
  const listStatus: DataStatus = status !== 'ready' ? status : shown.length ? 'ready' : 'noResults';

  const filters = (
    <Flex vertical gap={8}>
      <Input prefix={<SearchOutlined />} placeholder="Biển số, tài xế" allowClear value={search} onChange={(e) => setSearch(e.target.value)} />
      <Select<LiveStatus | 'all'>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: `Tất cả trạng thái (${positions.length})` },
          ...(Object.keys(LIVE_STATUS) as LiveStatus[]).map((k) => ({ value: k, label: <Badge color={LIVE_STATUS[k].color} text={`${LIVE_STATUS[k].label} (${positions.filter((p) => p.status === k).length})`} /> })),
        ]}
      />
    </Flex>
  );

  const list = (
    <DataState status={listStatus} objectName="xe" query={search || undefined} onClearFilters={() => { setSearch(''); setFilter('all'); }}>
      {shown.map((p) => (
        <div
          key={p.id}
          role="button"
          tabIndex={0}
          onClick={() => setSelectedId(p.id)}
          onKeyDown={(e) => e.key === 'Enter' && setSelectedId(p.id)}
          style={{ padding: '10px 12px', borderRadius: token.borderRadius, cursor: 'pointer', background: p.id === selectedId ? token.controlItemBgActive : undefined }}
        >
          <Flex justify="space-between" align="center">
            <Typography.Text strong>{p.plate}</Typography.Text>
            <Badge status={LIVE_STATUS[p.status].badge} text={LIVE_STATUS[p.status].label} />
          </Flex>
          <Flex justify="space-between">
            <Typography.Text type="secondary" ellipsis style={{ maxWidth: 200 }}>{`${p.driver ?? '—'} · ${p.place}`}</Typography.Text>
            <Typography.Text type="secondary">{p.speedKmh} km/h</Typography.Text>
          </Flex>
        </div>
      ))}
    </DataState>
  );

  const detail = current && (
    <Flex vertical gap={8}>
      <Flex justify="space-between" align="center">
        <Typography.Title level={5} style={{ margin: 0 }}>{current.plate}</Typography.Title>
        <Badge status={LIVE_STATUS[current.status].badge} text={LIVE_STATUS[current.status].label} />
      </Flex>
      <Descriptions size="small" column={1} items={[
        { key: 'd', label: 'Tài xế', children: current.driver ?? '—' },
        { key: 's', label: 'Tốc độ', children: `${current.speedKmh} km/h` },
        { key: 'p', label: 'Vị trí', children: current.place },
        { key: 'u', label: 'Cập nhật', children: formatTime(current.updatedAt, true) },
      ]} />
      <Flex gap={8}>
        <Button block icon={<HistoryOutlined />}>Lộ trình</Button>
        <Button block icon={<PhoneOutlined />}>Gọi tài xế</Button>
      </Flex>
    </Flex>
  );

  // AppShell header height (border-box, includes the tenant strip); the Shell hides its footer on this page.
  const headerH = device.mobile ? 56 : 64;
  const map = listMode ? (
    <div style={{ padding: 16, height: '100%', overflow: 'auto', background: token.colorBgContainer }}>
      <Button onClick={() => setListMode(false)} style={{ marginBottom: 12 }}>Thử lại bản đồ</Button>
      {filters}
      <div style={{ marginTop: 8 }}>{list}</div>
    </div>
  ) : (
    <MapView vehicles={shown.map((p) => ({ id: p.id, plate: p.plate, lat: p.lat, lng: p.lng, status: p.status }))} selectedId={selectedId} onSelect={setSelectedId} onShowList={() => setListMode(true)} />
  );

  return (
    <PageContainer bleed>
      <div style={{ position: 'relative', height: `calc(100vh - ${headerH}px)` }}>
        {/* On mobile the bottom sheet covers the lower 46%: keep the map (and its failed-state actions) above it. */}
        <div style={{ position: 'absolute', inset: 0, bottom: !listMode && device.mobile ? '46%' : 0 }}>{map}</div>
        {!listMode && device.mobile && (
          <Section style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '46%', borderRadius: '16px 16px 0 0', boxShadow: token.boxShadow, overflow: 'auto' }}>
            <div style={{ width: 40, height: 4, borderRadius: 2, background: '#d9d9d9', margin: '-8px auto 12px' }} />
            {detail}
            <Divider style={{ margin: '12px 0' }} />
            {filters}
            {list}
          </Section>
        )}
        {!listMode && !device.mobile && (
          <>
            <Section title={`Xe (${shown.length}/${positions.length})`} style={{ position: 'absolute', top: 16, left: 16, width: 340, maxHeight: 'calc(100% - 32px)', overflow: 'auto', boxShadow: token.boxShadow }}>
              {filters}
              <div style={{ marginTop: 8 }}>{list}</div>
            </Section>
            {detail && <Section style={{ position: 'absolute', top: 16, right: 16, width: 300, boxShadow: token.boxShadow }}>{detail}</Section>}
          </>
        )}
      </div>
    </PageContainer>
  );
}
