import { AuditOutlined, CheckCircleOutlined, DollarOutlined, FallOutlined, ReloadOutlined, RiseOutlined, WarningOutlined } from '@ant-design/icons';
import { AMOUNT_NEGATIVE, DataState, EMPTY_VALUE, formatDate, formatDateTime, formatMoney, formatNumber, PageContainer, Section, tableStateProps, useDevice, useTenant, type DataStatus } from '@staxi/basis';
import { App, Button, Card, Col, DatePicker, Descriptions, Flex, Input, Modal, Row, Table, Tag, theme, Timeline, Tooltip, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Kpi } from '../components/Kpi';
import { LedgerAmount } from '../components/LedgerAmount';
import { LEDGER_START } from '../mock/invoices';
import { MOCK_TODAY, tenantDay } from '../mock/shipments';
import { ServiceError } from '../services/common';
import { monthLabel, receivablesLedger, reconcile, type AgeingKey, type Ledger, type LedgerRow } from '../services/invoices';

/** Ageing colours: antd blue-3 #91caff, gold-4 #ffd666, orange-5 #ffa940, red-4 #ff7875; every bucket is also labelled with its amount. */
export const AGEING_COLOR: Record<AgeingKey, string> = { d30: '#91caff', d60: '#ffd666', d90: '#ffa940', over90: '#ff7875' };

const CURRENT_MONTH = tenantDay(MOCK_TODAY).slice(0, 7);
const tabular = { fontVariantNumeric: 'tabular-nums' } as const;

function DueDate({ day, asOf }: { day?: string; asOf: string }) {
  if (!day) return <span>—</span>;
  const late = day < asOf;
  return <span style={{ ...tabular, color: late ? AMOUNT_NEGATIVE : undefined, whiteSpace: 'nowrap' }}>{formatDate(day)}</span>;
}

/** Stacked ageing bar with a legend row per bucket (label, invoice count, amount). */
function AgeingBar({ ledger }: { ledger: Ledger }) {
  const { token } = theme.useToken();
  const total = ledger.ageing.reduce((s, b) => s + b.amount, 0);
  if (!total) return <Typography.Text type="secondary">Không có khoản quá hạn</Typography.Text>;
  return (
    <Flex vertical gap={16}>
      <div style={{ display: 'flex', height: 16, borderRadius: token.borderRadiusSM, overflow: 'hidden', background: token.colorFillTertiary }} role="img" aria-label={`Tuổi nợ quá hạn, tổng ${formatMoney(total)}`}>
        {ledger.ageing.filter((b) => b.amount > 0).map((b) => (
          <Tooltip key={b.key} title={`${b.label}: ${formatMoney(b.amount)}`}>
            <div style={{ width: `${(b.amount / total) * 100}%`, background: AGEING_COLOR[b.key] }} />
          </Tooltip>
        ))}
      </div>
      <Row gutter={[16, 12]}>
        {ledger.ageing.map((b) => (
          <Col key={b.key} xs={12} md={6}>
            <Flex gap={8} align="start">
              <span style={{ width: 10, height: 10, borderRadius: 2, background: AGEING_COLOR[b.key], marginTop: 6, flex: 'none' }} />
              <div style={{ minWidth: 0 }}>
                <Typography.Text type="secondary">{`Quá hạn ${b.label}`}</Typography.Text>
                <div><LedgerAmount value={b.amount} alert strong /></div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{`${formatNumber(b.count)} hoá đơn`}</Typography.Text>
              </div>
            </Flex>
          </Col>
        ))}
      </Row>
    </Flex>
  );
}

/** LedgerPage: receivables per customer of the current tenant for one month, with ageing and reconciliation. */
export function ReceivablesPage() {
  const device = useDevice();
  const { tenant } = useTenant();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [ledger, setLedger] = useState<Ledger>();
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  /** `fresh` (tenant, month or search changed) shows `loading`, so another period's or tenant's numbers are never shown as current. */
  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    setStatus((s) => (!fresh && (s === 'ready' || s === 'refreshing') ? 'refreshing' : 'loading'));
    try {
      const data = await receivablesLedger(tenant.id, month, search);
      if (n !== seq.current) return;
      setLedger(data);
      setStatus('ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id, month, search]);
  useEffect(() => { void load(true); }, [load]);

  const ready = status === 'ready' || status === 'refreshing';
  const l = ready ? ledger : undefined;
  const clearFilters = () => { setSearch(''); setSearchText(''); };
  const tableStatus: DataStatus = l && !l.rows.length ? (search ? 'noResults' : 'empty') : status;
  const state = (objectName: string, s: DataStatus = status) => ({ status: s, objectName, error, onRetry: () => void load(), query: search || undefined, onClearFilters: clearFilters });
  const canReconcile = !!l && !l.reconciled && !search && l.rows.length > 0;
  const gutter: [number, number] = device.mobile ? [12, 12] : [24, 24];

  const doReconcile = async () => {
    setBusy(true);
    try {
      const next = await reconcile(tenant.id, month);
      setLedger(next);
      setConfirmOpen(false);
      message.success(`Đã đối soát công nợ kỳ ${monthLabel(month)}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không đối soát được kỳ ${monthLabel(month)}`);
    } finally {
      setBusy(false);
    }
  };

  const picker = (
    <DatePicker
      picker="month"
      value={dayjs(`${month}-01`)}
      onChange={(d: Dayjs | null) => d && setMonth(d.format('YYYY-MM'))}
      format="MM/YYYY"
      allowClear={false}
      aria-label="Kỳ công nợ"
      disabledDate={(d) => d.format('YYYY-MM') < LEDGER_START || d.format('YYYY-MM') > CURRENT_MONTH}
      style={{ width: device.mobile ? 112 : 140 }}
    />
  );

  /** KPI money: exact zero shows "—" (same rule as `LedgerAmount`). */
  const kpiMoney = (v: number) => (v === 0 ? EMPTY_VALUE : formatMoney(v));
  const k = l?.kpis;
  const tiles = [
    { key: 'closing', title: 'Phải thu cuối kỳ', icon: <DollarOutlined />, value: k && kpiMoney(k.closing), hint: k && `${formatNumber(k.customers)} khách hàng` },
    { key: 'debit', title: 'Phát sinh Nợ', icon: <RiseOutlined />, value: k && kpiMoney(k.debit), hint: 'Hoá đơn phát hành trong kỳ' },
    { key: 'credit', title: 'Đã thu (Phát sinh Có)', icon: <FallOutlined />, value: k && kpiMoney(k.credit), hint: 'Thanh toán nhận trong kỳ' },
    {
      key: 'overdue',
      title: 'Quá hạn',
      icon: <WarningOutlined />,
      value: k && kpiMoney(k.overdue),
      color: k && k.overdue > 0 ? AMOUNT_NEGATIVE : undefined,
      hint: l && (l.overdueCustomers ? `${formatNumber(l.overdueCustomers)} khách hàng quá hạn` : 'Không có khoản quá hạn'),
    },
  ];

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Khách hàng, mã số thuế" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 280 }} />
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void load()} /></Tooltip>}
    </Flex>
  );

  const money = (key: 'opening' | 'debit' | 'credit' | 'closing') => ({ dataIndex: key, align: 'right' as const, render: (v: number) => <LedgerAmount value={v} /> });
  const total = (v: number, alert?: boolean) => <LedgerAmount value={v} alert={alert} strong />;
  const table = (
    <Table<LedgerRow>
      {...tableStateProps(state('công nợ', tableStatus))}
      size="middle"
      rowKey="customerId"
      dataSource={l?.rows ?? []}
      scroll={{ x: 960 }}
      style={{ marginTop: 12 }}
      pagination={false}
      columns={[
        {
          title: 'Khách hàng',
          dataIndex: 'customerName',
          fixed: 'left',
          width: 280,
          render: (name: string, r) => (
            <div style={{ minWidth: 0 }}>
              <Link to={`/accounting/invoices?q=${encodeURIComponent(r.taxCode)}`}>{name}</Link>
              <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{`MST ${r.taxCode}`}</Typography.Text></div>
            </div>
          ),
        },
        { title: 'Đầu kỳ', ...money('opening') },
        { title: 'Phát sinh Nợ', ...money('debit') },
        { title: 'Phát sinh Có', ...money('credit') },
        { title: 'Cuối kỳ', ...money('closing') },
        { title: 'Quá hạn', dataIndex: 'overdue', align: 'right', render: (v: number) => <LedgerAmount value={v} alert /> },
        { title: 'Hạn thanh toán', dataIndex: 'nextDue', align: 'right', render: (d: string | undefined) => <DueDate day={d} asOf={l?.asOf ?? ''} /> },
      ]}
      summary={() =>
        l && l.rows.length ? (
          <Table.Summary fixed>
            <Table.Summary.Row style={{ background: token.colorFillAlter, fontWeight: 600 }}>
              <Table.Summary.Cell index={0}>
                {/* The fixed (sticky) cell paints its own white background; overlay the same fill as the row. */}
                <div aria-hidden style={{ position: 'absolute', inset: 0, background: token.colorFillAlter, pointerEvents: 'none' }} />
                <span style={{ position: 'relative', fontWeight: 600 }}>{`Tổng cộng · ${formatNumber(l.rows.length)} khách hàng`}</span>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right">{total(l.totals.opening)}</Table.Summary.Cell>
              <Table.Summary.Cell index={2} align="right">{total(l.totals.debit)}</Table.Summary.Cell>
              <Table.Summary.Cell index={3} align="right">{total(l.totals.credit)}</Table.Summary.Cell>
              <Table.Summary.Cell index={4} align="right">{total(l.totals.closing)}</Table.Summary.Cell>
              <Table.Summary.Cell index={5} align="right">{total(l.totals.overdue, true)}</Table.Summary.Cell>
              <Table.Summary.Cell index={6} />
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
  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...state('công nợ', tableStatus)}>
        {l && (
          <Flex vertical gap={8}>
            {l.rows.map((r) => (
              <Card key={r.customerId} size="small">
                <Typography.Text strong>{r.customerName}</Typography.Text>
                <div style={{ marginBottom: 4 }}><Typography.Text type="secondary" style={{ fontSize: 12 }}>{`MST ${r.taxCode}`}</Typography.Text></div>
                {line('Đầu kỳ', <LedgerAmount value={r.opening} />)}
                {line('Phát sinh Nợ', <LedgerAmount value={r.debit} />)}
                {line('Phát sinh Có', <LedgerAmount value={r.credit} />)}
                {line('Cuối kỳ', <LedgerAmount value={r.closing} strong />)}
                {line('Quá hạn', <LedgerAmount value={r.overdue} alert />)}
                {line('Hạn thanh toán', <DueDate day={r.nextDue} asOf={l.asOf} />)}
              </Card>
            ))}
            <Card size="small" style={{ background: token.colorFillAlter }} aria-label="Tổng cộng">
              <Typography.Text strong>{`Tổng cộng · ${formatNumber(l.rows.length)} khách hàng`}</Typography.Text>
              {line('Đầu kỳ', total(l.totals.opening))}
              {line('Phát sinh Nợ', total(l.totals.debit))}
              {line('Phát sinh Có', total(l.totals.credit))}
              {line('Cuối kỳ', total(l.totals.closing))}
              {line('Quá hạn', total(l.totals.overdue, true))}
            </Card>
          </Flex>
        )}
      </DataState>
    </div>
  );

  const reconciledTag = l && (l.reconciled ? <Tag color="success" icon={<CheckCircleOutlined />} style={{ marginInlineEnd: 0 }}>Đã đối soát</Tag> : <Tag style={{ marginInlineEnd: 0 }}>Chưa đối soát</Tag>);

  return (
    <>
      <PageContainer
        title="Công nợ"
        status={reconciledTag}
        subtitle={`Kỳ ${monthLabel(month)} · ${tenant.name}`}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Kế toán' }, { title: 'Công nợ' }]}
        actions={
          <>
            {picker}
            {canReconcile && <Button type="primary" icon={<AuditOutlined />} onClick={() => setConfirmOpen(true)}>Đối soát</Button>}
          </>
        }
        actionsMobile={
          <>
            {picker}
            {canReconcile && <Button type="primary" icon={<AuditOutlined />} aria-label="Đối soát" onClick={() => setConfirmOpen(true)} />}
          </>
        }
      >
        <Row gutter={gutter}>
          {tiles.map((t) => (
            <Col key={t.key} xs={12} lg={6}>
              <Section style={{ height: '100%' }}>
                <DataState {...state(t.title.toLowerCase())} skeleton={<Flex vertical gap={8}><Typography.Text type="secondary">{t.title}</Typography.Text><div style={{ height: 32 }} /></Flex>}>
                  <Kpi title={t.title} value={t.value} icon={t.icon} hint={t.hint} color={t.color} />
                </DataState>
              </Section>
            </Col>
          ))}
        </Row>
        <Section title="Tuổi nợ quá hạn" extra={l && <Typography.Text type="secondary">{`Tính đến ${formatDate(l.asOf)}`}</Typography.Text>}>
          <DataState {...state('tuổi nợ')}>{l && <AgeingBar ledger={l} />}</DataState>
        </Section>
        <Section title={device.mobile ? 'Công nợ theo khách hàng' : undefined} flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
          {toolbar}
          {device.mobile ? cards : table}
        </Section>
        <Section title="Lịch sử ghi sổ">
          <DataState {...state('lịch sử ghi sổ')}>
            {l && (l.audit.length ? (
              <Timeline
                items={l.audit.map((e) => ({
                  key: e.id,
                  color: e.action.startsWith('Đối soát') ? 'green' : e.action.startsWith('Huỷ') ? 'gray' : 'blue',
                  content: (
                    <>
                      <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{formatDateTime(e.at)}</Typography.Text></div>
                      <Typography.Text strong>{e.action}</Typography.Text>
                      <div><Typography.Text type="secondary">{[e.detail, e.actor].filter(Boolean).join(' · ')}</Typography.Text></div>
                      {e.invoiceId && <Link to={`/accounting/invoices/${e.invoiceId}`}>Xem hoá đơn</Link>}
                    </>
                  ),
                }))}
              />
            ) : (
              <Typography.Text type="secondary">Chưa có thao tác ghi sổ trong kỳ.</Typography.Text>
            ))}
          </DataState>
        </Section>
      </PageContainer>
      <Modal
        open={confirmOpen}
        title={`Đối soát công nợ kỳ ${monthLabel(month)}?`}
        okText="Đối soát"
        cancelText="Huỷ"
        okButtonProps={{ loading: busy }}
        onOk={() => void doReconcile()}
        onCancel={() => setConfirmOpen(false)}
        width={device.mobile ? '100%' : 520}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">Số dư cuối kỳ sẽ được chốt cho kỳ này và ghi vào lịch sử ghi sổ.</Typography.Paragraph>
        {l && (
          <Descriptions
            column={1}
            size="small"
            bordered
            items={[
              { key: 'period', label: 'Kỳ', children: `${monthLabel(month)} · ${tenant.name}` },
              { key: 'customers', label: 'Khách hàng', children: formatNumber(l.kpis.customers) },
              { key: 'closing', label: 'Tổng phải thu cuối kỳ', children: <LedgerAmount value={l.kpis.closing} strong /> },
              { key: 'overdue', label: 'Trong đó quá hạn', children: <LedgerAmount value={l.kpis.overdue} alert /> },
            ]}
          />
        )}
      </Modal>
    </>
  );
}
