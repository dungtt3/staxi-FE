import { CarOutlined, CheckCircleOutlined, ClockCircleOutlined, DollarOutlined, DownloadOutlined, FilterOutlined, MoreOutlined, PrinterOutlined } from '@ant-design/icons';
import { DataState, EMPTY_VALUE, formatMoney, formatNumber, formatPercent, PageContainer, Section, StateBlock, tableStateProps, useDevice, useTenant, type DataStatus } from '@staxi/basis';
import { App, Badge, Button, Card, Col, DatePicker, Drawer, Dropdown, Flex, Form, Row, Segmented, Select, Table, theme, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BarChart } from '../components/BarChart';
import { Kpi } from '../components/Kpi';
import { LedgerAmount } from '../components/LedgerAmount';
import { download } from '../download';
import { ServiceError } from '../services/common';
import { monthLabel } from '../services/invoices';
import { defaultReportPeriod, operationsReport, periodLabel, REPORT_CURRENT_MONTH, reportCsv, reportFileName, reportQueryErrors, type OperationsReport, type ReportFigures, type ReportRow } from '../services/reports';

const tabular = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;

/** Print: hide the Shell (Sider, Header, Footer) and the page's controls; keep the report itself. */
const PRINT_CSS = `@media print {
  .ant-layout-sider, .ant-layout-header, .ant-layout-footer, .ant-drawer, .no-print { display: none !important; }
  .ant-layout, .ant-layout-content { background: #fff !important; }
  .ant-card { break-inside: avoid; }
}`;

/** A count cell: exact zero shows "—". */
const Count = ({ value, strong }: { value: number; strong?: boolean }) => <span style={{ ...tabular, fontWeight: strong ? 600 : undefined }}>{value === 0 ? EMPTY_VALUE : formatNumber(value)}</span>;

/** On-time rate with its counts ("90,0% · 9/10"); "—" when nothing was delivered. */
function OnTime({ f, strong }: { f: ReportFigures; strong?: boolean }) {
  if (f.onTimeRate === null) return <span style={tabular}>{EMPTY_VALUE}</span>;
  return (
    <span style={{ ...tabular, fontWeight: strong ? 600 : undefined }}>
      {formatPercent(f.onTimeRate)}
      <Typography.Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>{` · ${formatNumber(f.onTime)}/${formatNumber(f.delivered)}`}</Typography.Text>
    </span>
  );
}

/** Millions with one decimal for bar labels: `12500000` → `12,5 tr`. */
const compactMoney = (v: number) => (v === 0 ? EMPTY_VALUE : `${formatNumber(v / 1_000_000, 1)} tr`);

type TrendMetric = 'shipments' | 'revenue';

/** ReportPage: filters in the Page header (a bottom Drawer on mobile), KPI tiles, monthly trend, summary per branch with totals, export and print. */
export function ReportsPage() {
  const device = useDevice();
  const { tenant, tenants } = useTenant();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [period, setPeriod] = useState(defaultReportPeriod);
  const [branches, setBranches] = useState<string[]>([tenant.id]);
  const [metric, setMetric] = useState<TrendMetric>('shipments');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [report, setReport] = useState<OperationsReport>();
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const seq = useRef(0);

  // Switching the current tenant resets the branch filter to it.
  const [shownTenant, setShownTenant] = useState(tenant.id);
  if (shownTenant !== tenant.id) {
    setShownTenant(tenant.id);
    setBranches([tenant.id]);
  }

  const { from, to } = period;
  const branchKey = branches.join(',');
  const errors = useMemo(() => reportQueryErrors({ tenantIds: branchKey ? branchKey.split(',') : [], from, to }), [branchKey, from, to]);
  const invalid = !!(errors.tenantIds || errors.period);

  /** `fresh` (filters changed) shows `loading`, so another period's or branch's figures are never shown as current. */
  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    if (invalid) return; // field errors are shown; no request
    setStatus((s) => (!fresh && (s === 'ready' || s === 'refreshing') ? 'refreshing' : 'loading'));
    try {
      const data = await operationsReport({ tenantIds: branchKey.split(','), from, to });
      if (n !== seq.current) return;
      setReport(data);
      setStatus('ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [invalid, branchKey, from, to]);
  useEffect(() => { void load(true); }, [load]);

  const r = !invalid && (status === 'ready' || status === 'refreshing') ? report : undefined;
  const state = (objectName: string, s: DataStatus = status) => ({ status: s, objectName, error, onRetry: () => void load() });
  const resetFilters = () => { setPeriod(defaultReportPeriod()); setBranches([tenant.id]); };
  const gutter: [number, number] = device.mobile ? [12, 12] : [24, 24];

  const exportCsv = () => {
    if (!r) return;
    download(reportFileName(r), reportCsv(r), 'text/csv;charset=utf-8');
    message.success(`Đã xuất báo cáo ${periodLabel(r.from, r.to)}`);
  };
  const print = () => window.print();

  // ——— Filters ———
  const periodField = (
    <DatePicker.RangePicker
      picker="month"
      format="MM/YYYY"
      order={false}
      allowClear={false}
      value={[dayjs(`${from}-01`), dayjs(`${to}-01`)]}
      onChange={(v) => {
        const [a, b] = (v ?? []) as [Dayjs | null, Dayjs | null];
        if (a && b) setPeriod({ from: a.format('YYYY-MM'), to: b.format('YYYY-MM') });
      }}
      disabledDate={(d) => d.format('YYYY-MM') > REPORT_CURRENT_MONTH}
      placeholder={['Từ tháng', 'Đến tháng']}
      aria-label="Kỳ báo cáo"
      status={errors.period ? 'error' : undefined}
      style={{ width: device.mobile ? '100%' : 230 }}
    />
  );
  const branchField = (
    <Select
      mode="multiple"
      value={branches}
      onChange={setBranches}
      options={tenants.map((t) => ({ value: t.id, label: t.shortName }))}
      placeholder="Chọn chi nhánh"
      aria-label="Chi nhánh"
      maxTagCount={device.mobile ? undefined : 2}
      status={errors.tenantIds ? 'error' : undefined}
      style={{ width: device.mobile ? '100%' : 260 }}
    />
  );
  const filters = (vertical: boolean) => (
    <Form layout={vertical ? 'vertical' : 'inline'} component={false}>
      <Form.Item label={vertical ? 'Kỳ báo cáo' : undefined} validateStatus={errors.period ? 'error' : undefined} help={errors.period} style={{ marginBottom: vertical ? 16 : 0, marginInlineEnd: 0 }}>
        {periodField}
      </Form.Item>
      <Form.Item label={vertical ? 'Chi nhánh' : undefined} validateStatus={errors.tenantIds ? 'error' : undefined} help={errors.tenantIds} style={{ marginBottom: 0, marginInlineEnd: 0 }}>
        {branchField}
      </Form.Item>
    </Form>
  );
  const errorCount = (errors.period ? 1 : 0) + (errors.tenantIds ? 1 : 0);

  const actions = (
    <span className="no-print" style={{ display: 'contents' }}>
      <Flex gap={8} align="start" wrap>
        {filters(false)}
        <Button icon={<PrinterOutlined />} onClick={print} disabled={!r}>In / PDF</Button>
        <Button type="primary" icon={<DownloadOutlined />} onClick={exportCsv} disabled={!r}>Xuất Excel</Button>
      </Flex>
    </span>
  );
  const actionsMobile = (
    <span className="no-print" style={{ display: 'contents' }}>
      <Badge count={errorCount} size="small">
        <Button icon={<FilterOutlined />} onClick={() => setFiltersOpen(true)}>Bộ lọc</Button>
      </Badge>
      <Dropdown
        disabled={!r}
        menu={{
          items: [
            { key: 'csv', icon: <DownloadOutlined />, label: 'Xuất Excel', onClick: exportCsv },
            { key: 'print', icon: <PrinterOutlined />, label: 'In / PDF', onClick: print },
          ],
        }}
      >
        <Button icon={<MoreOutlined />} aria-label="Xuất báo cáo" />
      </Dropdown>
    </span>
  );

  // ——— KPIs ———
  const k = r?.totals;
  const count = (v: number) => (v === 0 ? EMPTY_VALUE : formatNumber(v));
  const tiles = [
    { key: 'shipments', title: 'Chuyến', icon: <CarOutlined />, value: k && count(k.shipments), hint: r && `${formatNumber(r.rows.length)} chi nhánh · ${periodLabel(r.from, r.to)}` },
    { key: 'delivered', title: 'Đã giao', icon: <CheckCircleOutlined />, value: k && count(k.delivered), hint: k && (k.shipments ? `${formatPercent((k.delivered / k.shipments) * 100)} số chuyến` : 'Chưa có chuyến') },
    { key: 'revenue', title: 'Doanh thu', icon: <DollarOutlined />, value: k && (k.revenue === 0 ? EMPTY_VALUE : formatMoney(k.revenue)), hint: 'Hoá đơn đã phát hành' },
    { key: 'onTime', title: 'Tỷ lệ đúng hạn', icon: <ClockCircleOutlined />, value: k && formatPercent(k.onTimeRate), hint: k && (k.delivered ? `${formatNumber(k.onTime)}/${formatNumber(k.delivered)} chuyến đã giao` : 'Chưa có chuyến đã giao') },
  ];

  // ——— Trend ———
  const trend = r && (
    <BarChart
      label={metric === 'shipments' ? 'Số chuyến theo tháng' : 'Doanh thu theo tháng'}
      height={200}
      data={r.trend.map((m) => {
        const value = metric === 'shipments' ? m.shipments : m.revenue;
        return {
          key: m.month,
          label: monthLabel(m.month),
          value,
          valueLabel: metric === 'shipments' ? count(value) : compactMoney(value),
          ariaLabel: `${monthLabel(m.month)}: ${metric === 'shipments' ? `${formatNumber(value)} chuyến` : formatMoney(value)}`,
          highlight: m.month === REPORT_CURRENT_MONTH,
        };
      })}
    />
  );

  // ——— Summary ———
  const tableStatus: DataStatus = r && !r.rows.length ? 'empty' : status;
  const table = (
    <Table<ReportRow>
      {...tableStateProps(state('báo cáo', tableStatus))}
      size="middle"
      rowKey="tenantId"
      dataSource={r?.rows ?? []}
      scroll={{ x: 820 }}
      sticky={{ offsetHeader: device.mobile ? 56 : 64 }}
      pagination={false}
      columns={[
        { title: 'Chi nhánh', dataIndex: 'tenantName', fixed: 'left', width: 240 },
        { title: 'Số xe', dataIndex: 'vehicles', align: 'right', render: (v: number) => <Count value={v} /> },
        { title: 'Chuyến', dataIndex: 'shipments', align: 'right', render: (v: number) => <Count value={v} /> },
        { title: 'Đã giao', dataIndex: 'delivered', align: 'right', render: (v: number) => <Count value={v} /> },
        { title: 'Đúng hạn', key: 'onTime', align: 'right', render: (_: unknown, row) => <OnTime f={row} /> },
        { title: 'Doanh thu', dataIndex: 'revenue', align: 'right', render: (v: number) => <LedgerAmount value={v} /> },
      ]}
      summary={() =>
        r && r.rows.length ? (
          <Table.Summary fixed>
            <Table.Summary.Row style={{ background: token.colorFillAlter, fontWeight: 600 }}>
              <Table.Summary.Cell index={0}>
                {/* The fixed (sticky) cell paints its own white background; overlay the same fill as the row. */}
                <div aria-hidden style={{ position: 'absolute', inset: 0, background: token.colorFillAlter, pointerEvents: 'none' }} />
                <span style={{ position: 'relative', fontWeight: 600 }}>{`Tổng cộng · ${formatNumber(r.rows.length)} chi nhánh`}</span>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right"><Count value={r.totals.vehicles} strong /></Table.Summary.Cell>
              <Table.Summary.Cell index={2} align="right"><Count value={r.totals.shipments} strong /></Table.Summary.Cell>
              <Table.Summary.Cell index={3} align="right"><Count value={r.totals.delivered} strong /></Table.Summary.Cell>
              <Table.Summary.Cell index={4} align="right"><OnTime f={r.totals} strong /></Table.Summary.Cell>
              <Table.Summary.Cell index={5} align="right"><LedgerAmount value={r.totals.revenue} strong /></Table.Summary.Cell>
            </Table.Summary.Row>
          </Table.Summary>
        ) : null
      }
    />
  );

  const line = (label: string, value: ReactNode) => (
    <Flex justify="space-between" gap={8}>
      <Typography.Text type="secondary">{label}</Typography.Text>
      {value}
    </Flex>
  );
  const figures = (f: ReportFigures & { vehicles: number }, strong?: boolean) => (
    <>
      {line('Số xe', <Count value={f.vehicles} strong={strong} />)}
      {line('Chuyến', <Count value={f.shipments} strong={strong} />)}
      {line('Đã giao', <Count value={f.delivered} strong={strong} />)}
      {line('Đúng hạn', <OnTime f={f} strong={strong} />)}
      {line('Doanh thu', <LedgerAmount value={f.revenue} strong={strong} />)}
    </>
  );
  const cards = (
    <DataState {...state('báo cáo', tableStatus)}>
      {r && (
        <Flex vertical gap={8}>
          {r.rows.map((row) => (
            <Card key={row.tenantId} size="small" aria-label={row.tenantName}>
              <Typography.Text strong>{row.tenantName}</Typography.Text>
              {figures(row)}
            </Card>
          ))}
          <Card size="small" style={{ background: token.colorFillAlter }} aria-label="Tổng cộng">
            <Typography.Text strong>{`Tổng cộng · ${formatNumber(r.rows.length)} chi nhánh`}</Typography.Text>
            {figures(r.totals, true)}
          </Card>
        </Flex>
      )}
    </DataState>
  );

  const subtitle = `${periodLabel(from, to)} · ${branches.length === 1 ? (tenants.find((t) => t.id === branches[0])?.name ?? '') : branches.length ? `${formatNumber(branches.length)} chi nhánh` : 'Chưa chọn chi nhánh'}`;

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageContainer
        title="Báo cáo"
        subtitle={subtitle}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Báo cáo' }]}
        actions={actions}
        actionsMobile={actionsMobile}
      >
        {invalid ? (
          <Section>
            <StateBlock
              icon={<FilterOutlined />}
              title={errors.tenantIds ?? errors.period}
              text="Sửa bộ lọc để xem báo cáo."
              actions={<Button onClick={resetFilters}>Đặt lại bộ lọc</Button>}
            />
          </Section>
        ) : (
          <>
            <Row gutter={gutter}>
              {tiles.map((t) => (
                <Col key={t.key} xs={12} lg={6}>
                  <Section style={{ height: '100%' }}>
                    <DataState {...state(t.title.toLowerCase())} skeleton={<Flex vertical gap={8}><Typography.Text type="secondary">{t.title}</Typography.Text><div style={{ height: 32 }} /></Flex>}>
                      <Kpi title={t.title} value={t.value} icon={t.icon} hint={t.hint} />
                    </DataState>
                  </Section>
                </Col>
              ))}
            </Row>
            <Section
              title="Xu hướng theo tháng"
              extra={
                <span className="no-print">
                  <Segmented<TrendMetric>
                    size="small"
                    value={metric}
                    onChange={setMetric}
                    options={[{ value: 'shipments', label: 'Chuyến' }, { value: 'revenue', label: 'Doanh thu' }]}
                  />
                </span>
              }
            >
              <DataState {...state('xu hướng')}>{trend}</DataState>
            </Section>
            <Section title="Tổng hợp theo chi nhánh" flush={!device.mobile && tableStatus === 'ready'} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
              {device.mobile ? cards : table}
            </Section>
          </>
        )}
      </PageContainer>
      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Bộ lọc"
        placement="bottom"
        size="auto"
        footer={<Button block onClick={() => setFiltersOpen(false)}>Xong</Button>}
      >
        {filters(true)}
      </Drawer>
    </>
  );
}
