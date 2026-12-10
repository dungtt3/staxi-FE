import { ReloadOutlined } from '@ant-design/icons';
import { DataState, formatDate, INVOICE_STATUS, PageContainer, Section, tableStateProps, useDevice, useTenant, type InvoiceStatus } from '@staxi/basis';
import { Badge, Button, Card, DatePicker, Flex, Input, Select, Table, Tooltip, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { LedgerAmount } from '../components/LedgerAmount';
import { useListData } from '../hooks/useListData';
import { invoiceTitle, listInvoices, type InvoiceView } from '../services/invoices';

type Filter = InvoiceStatus | 'all';
const STATUS_KEYS = Object.keys(INVOICE_STATUS) as InvoiceStatus[];

/** Number and series; a draft has no number yet. */
function InvoiceNumber({ i }: { i: InvoiceView }) {
  return i.number ? <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{invoiceTitle(i)}</span> : <Typography.Text type="secondary">{`Nháp · ${i.series}`}</Typography.Text>;
}

function DueCell({ i }: { i: InvoiceView }) {
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {formatDate(i.dueDate)}
      {i.status === 'overdue' && <Typography.Text type="danger" style={{ fontSize: 12 }}>{` · ${i.overdueDays} ngày`}</Typography.Text>}
    </span>
  );
}

/** ListPage: invoices of the current tenant with search, status and month filters. `?q=` pre-fills the search. */
export function InvoicesPage() {
  const device = useDevice();
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [searchText, setSearchText] = useState(q);
  // Follow `?q=` when it changes (a ledger link, or the menu opening the plain list).
  useEffect(() => { setSearch(q); setSearchText(q); }, [q]);
  const [filter, setFilter] = useState<Filter>('all');
  const [month, setMonth] = useState<Dayjs | null>(null);

  const monthKey = month?.format('YYYY-MM');
  const { rows, status, error, reload } = useListData(
    () => listInvoices({ tenantId: tenant.id, search, status: filter, month: monthKey }),
    [tenant.id, search, filter, monthKey],
    !!search || filter !== 'all' || !!monthKey,
  );

  const clearFilters = () => {
    setSearch(''); setSearchText(''); setFilter('all'); setMonth(null);
    if (params.has('q')) setParams((p) => { p.delete('q'); return p; }, { replace: true });
  };
  const open = (i: InvoiceView) => navigate(`/accounting/invoices/${i.id}`);

  const stateOptions = {
    status,
    objectName: 'hoá đơn',
    query: search || undefined,
    error,
    onRetry: () => void reload(),
    onClearFilters: clearFilters,
  };

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Số hoá đơn, khách hàng, mã số thuế" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 300 }} />
      <Select<Filter>
        value={filter}
        onChange={setFilter}
        aria-label="Trạng thái"
        style={{ width: device.mobile ? '100%' : 220 }}
        options={[{ value: 'all', label: 'Tất cả trạng thái' }, ...STATUS_KEYS.map((k) => ({ value: k, label: <Badge status={INVOICE_STATUS[k].badge} text={INVOICE_STATUS[k].label} /> }))]}
      />
      <DatePicker picker="month" value={month} onChange={setMonth} format="MM/YYYY" placeholder="Tháng lập" aria-label="Tháng lập" style={{ width: device.mobile ? '100%' : 140 }} />
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void reload()} /></Tooltip>}
    </Flex>
  );

  const table = (
    <Table<InvoiceView>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={status === 'ready' || status === 'refreshing' ? rows : []}
      scroll={{ x: true }}
      style={{ marginTop: 12 }}
      onRow={(i) => ({ onClick: () => open(i), style: { cursor: 'pointer' } })}
      pagination={{ pageSize: 10, showTotal: (n) => `Tổng ${n} hoá đơn`, hideOnSinglePage: true }}
      columns={[
        { title: 'Số HĐ · ký hiệu', key: 'number', fixed: 'left', render: (_, i) => <Link to={`/accounting/invoices/${i.id}`} onClick={(e) => e.stopPropagation()}><InvoiceNumber i={i} /></Link> },
        { title: 'Khách hàng', dataIndex: 'customerName', ellipsis: true },
        { title: 'Ngày lập', dataIndex: 'date', responsive: ['xl'], render: (d: string) => formatDate(d) },
        { title: 'Hạn TT', key: 'due', render: (_, i) => <DueCell i={i} /> },
        { title: 'Tổng tiền', dataIndex: 'total', align: 'right', render: (v: number) => <LedgerAmount value={v} /> },
        { title: 'Còn lại', dataIndex: 'due', align: 'right', render: (v: number, i) => <LedgerAmount value={v} alert={i.status === 'overdue'} /> },
        { title: 'Trạng thái', dataIndex: 'status', render: (st: InvoiceStatus) => <Badge status={INVOICE_STATUS[st].badge} text={INVOICE_STATUS[st].label} /> },
      ]}
    />
  );

  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((i) => (
            <Card key={i.id} size="small" hoverable onClick={() => open(i)}>
              <Flex justify="space-between" align="center" gap={8}>
                <Typography.Text strong><InvoiceNumber i={i} /></Typography.Text>
                <Badge status={INVOICE_STATUS[i.status].badge} text={INVOICE_STATUS[i.status].label} style={{ flex: 'none' }} />
              </Flex>
              <Typography.Text ellipsis style={{ display: 'block' }}>{i.customerName}</Typography.Text>
              <Flex justify="space-between" gap={8}>
                <Typography.Text type="secondary">{`Lập ${formatDate(i.date)} · Hạn `}<DueCell i={i} /></Typography.Text>
              </Flex>
              <Flex justify="space-between" gap={8}>
                <Typography.Text type="secondary">Tổng <LedgerAmount value={i.total} /></Typography.Text>
                <Typography.Text type="secondary">Còn lại <LedgerAmount value={i.due} alert={i.status === 'overdue'} strong /></Typography.Text>
              </Flex>
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  return (
    <PageContainer
      title="Hoá đơn"
      subtitle={`${status === 'ready' ? rows.length : '…'} hoá đơn · ${tenant.name}`}
      breadcrumb={[{ title: 'Trang chủ' }, { title: 'Kế toán' }, { title: 'Hoá đơn' }]}
    >
      <Section flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
        {toolbar}
        {device.mobile ? cards : table}
      </Section>
    </PageContainer>
  );
}
