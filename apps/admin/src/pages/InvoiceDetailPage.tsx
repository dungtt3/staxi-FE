import { CloseCircleOutlined, DollarOutlined, MoreOutlined } from '@ant-design/icons';
import { Amount, AMOUNT_NEGATIVE, DataState, formatDate, formatDateTime, formatMoney, formatMoneyWords, formatNumber, INVOICE_STATUS, PageContainer, ReasonConfirmModal, Section, useDevice, useTenant, type DataStatus } from '@staxi/basis';
import { App, Button, Col, Descriptions, Divider, Dropdown, Empty, Flex, Form, Input, InputNumber, Modal, Progress, Result, Row, Select, Skeleton, Table, theme, Timeline, Typography } from 'antd';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { StatusTag } from '../components/StatusTag';
import type { InvoiceLine, PaymentMethod } from '../mock/invoices';
import { ServiceError } from '../services/common';
import { canCancel, cancelInvoice, getInvoice, invoiceTitle, PAYABLE, recordPayment, type InvoiceView } from '../services/invoices';

type LoadStatus = DataStatus | 'notFound';

const CANCEL_REASONS = [
  { value: 'Sai thông tin người mua', label: 'Sai thông tin người mua' },
  { value: 'Sai số tiền hoặc dịch vụ', label: 'Sai số tiền hoặc dịch vụ' },
  { value: 'Khách huỷ dịch vụ', label: 'Khách huỷ dịch vụ' },
  { value: 'other', label: 'Khác' },
];
const METHODS: PaymentMethod[] = ['Chuyển khoản', 'Tiền mặt'];
const tabular = { fontVariantNumeric: 'tabular-nums' } as const;
const percent = (rate: number) => `${formatNumber(rate * 100)}%`;

/** InvoicePage: one invoice of the current tenant as a document, with payments and audit history. Issued invoices are read-only. */
export function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const device = useDevice();
  const { tenant } = useTenant();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [invoice, setInvoice] = useState<InvoiceView>();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const seq = useRef(0);

  /** `fresh` (tenant or id changed) shows `loading`, so another tenant's invoice and its actions are never shown. */
  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    setStatus((s) => (!fresh && s === 'ready' ? 'refreshing' : 'loading'));
    try {
      const i = await getInvoice(tenant.id, id);
      if (n !== seq.current) return;
      setInvoice(i);
      setStatus(i ? 'ready' : 'notFound');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id, id]);
  useEffect(() => { void load(true); }, [load]);

  const toList = () => navigate('/accounting/invoices');
  const breadcrumb = (title: string) => [
    { title: 'Trang chủ' },
    { title: 'Kế toán' },
    { title: 'Hoá đơn', href: '/accounting/invoices', onClick: (e: MouseEvent) => { e.preventDefault(); toList(); } },
    { title },
  ];

  if (status === 'notFound') {
    return (
      <PageContainer breadcrumb={breadcrumb('Không tìm thấy')}>
        <Section plain>
          <Result
            status="404"
            title="Không tìm thấy hoá đơn"
            subTitle={`Hoá đơn không tồn tại hoặc không thuộc ${tenant.name}.`}
            extra={<Button type="primary" onClick={toList}>Về danh sách hoá đơn</Button>}
          />
        </Section>
      </PageContainer>
    );
  }

  if (!invoice || status === 'loading' || status === 'error') {
    return (
      <PageContainer title={status === 'error' ? 'Hoá đơn' : <Skeleton.Input active size="small" />} breadcrumb={breadcrumb('…')} onBack={toList}>
        <Section>
          <DataState status={status === 'error' ? 'error' : 'loading'} objectName="hoá đơn" error={error} onRetry={() => void load()}>
            {null}
          </DataState>
        </Section>
      </PageContainer>
    );
  }

  const i = invoice;
  const title = invoiceTitle(i);
  const canPay = PAYABLE.includes(i.status);
  const cancellable = canCancel(i);

  const doCancel = async ({ reason, note }: { reason: string; note?: string }) => {
    try {
      await cancelInvoice(i.id, reason === 'other' ? 'Khác' : reason, note?.trim() || undefined);
      message.success(`Đã huỷ hoá đơn ${title}`);
      setCancelOpen(false);
      void load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không huỷ được hoá đơn ${title}`);
    }
  };

  const mobileMenu = [
    ...(canPay ? [{ key: 'pay', icon: <DollarOutlined />, label: 'Ghi nhận thanh toán' }] : []),
    ...(cancellable ? [{ key: 'cancel', icon: <CloseCircleOutlined />, label: 'Huỷ hoá đơn', danger: true }] : []),
  ];

  const party = (label: string, name: string, taxCode: string, address: string) => (
    <div>
      <Typography.Text type="secondary" style={{ fontSize: 12, textTransform: 'uppercase' }}>{label}</Typography.Text>
      <div><Typography.Text strong>{name}</Typography.Text></div>
      <div><Typography.Text>{`Mã số thuế: ${taxCode}`}</Typography.Text></div>
      <div><Typography.Text type="secondary">{address}</Typography.Text></div>
    </div>
  );

  const totalRow = (label: ReactNode, value: number, strong?: boolean) => (
    <Flex justify="space-between" gap={8}>
      <Typography.Text strong={strong}>{label}</Typography.Text>
      <Amount value={value} strong={strong} />
    </Flex>
  );

  const lineService = (l: InvoiceLine) => (l.shipmentId ? <Link to={`/shipments/${l.shipmentId}`}>{l.service}</Link> : l.service);

  const linesTable = (
    <Table<InvoiceLine>
      size="small"
      rowKey="id"
      pagination={false}
      dataSource={i.lines}
      scroll={{ x: 640 }}
      columns={[
        { title: 'STT', key: 'no', width: 56, align: 'center', render: (_, __, n) => n + 1 },
        { title: 'Dịch vụ', dataIndex: 'service', render: (_: string, l) => lineService(l) },
        { title: 'ĐVT', dataIndex: 'unit', width: 96 },
        { title: 'SL', dataIndex: 'qty', width: 64, align: 'right', render: (q: number) => <span style={tabular}>{formatNumber(q)}</span> },
        { title: 'Đơn giá', dataIndex: 'unitPrice', width: 136, align: 'right', render: (v: number) => <Amount value={v} /> },
        { title: 'Thành tiền', key: 'amount', width: 136, align: 'right', render: (_, l) => <Amount value={l.qty * l.unitPrice} /> },
      ]}
    />
  );
  const linesList = (
    <Flex vertical gap={0}>
      {i.lines.map((l, n) => (
        <div key={l.id} style={{ padding: '8px 0', borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          <Typography.Text>{`${n + 1}. `}{lineService(l)}</Typography.Text>
          <Flex justify="space-between" gap={8}>
            <Typography.Text type="secondary" style={tabular}>{`${formatNumber(l.qty)} ${l.unit} × ${formatMoney(l.unitPrice)}`}</Typography.Text>
            <Amount value={l.qty * l.unitPrice} />
          </Flex>
        </div>
      ))}
    </Flex>
  );

  const doc = (
    <Section title="Hoá đơn giá trị gia tăng" extra={<Typography.Text type="secondary" style={tabular}>{`Ký hiệu ${i.series} · Số ${i.number || '—'}`}</Typography.Text>}>
      <Flex vertical gap={16}>
        <Typography.Text type="secondary">{`Ngày lập ${formatDate(i.date)} · Hạn thanh toán ${formatDate(i.dueDate)}`}</Typography.Text>
        <Row gutter={[24, 16]}>
          <Col xs={24} md={12}>{party('Đơn vị bán', i.seller.name, i.seller.taxCode, i.seller.address)}</Col>
          <Col xs={24} md={12}>{party('Người mua', i.customerName, i.customerTaxCode, i.customerAddress)}</Col>
        </Row>
        {device.mobile ? linesList : linesTable}
        <Flex vertical gap={4} style={{ marginInlineStart: device.mobile ? 0 : 'auto', minWidth: device.mobile ? undefined : 320 }}>
          {totalRow('Cộng tiền dịch vụ', i.subtotal)}
          {totalRow(`Thuế GTGT (${percent(i.vatRate)})`, i.vat)}
          <Divider style={{ margin: '4px 0' }} />
          {totalRow('Tổng tiền thanh toán', i.total, true)}
        </Flex>
        <Typography.Text>
          <Typography.Text type="secondary">Số tiền viết bằng chữ: </Typography.Text>
          <Typography.Text italic>{formatMoneyWords(i.total)}</Typography.Text>
        </Typography.Text>
        {i.status === 'void' && i.voidReason && <Typography.Text type="secondary">{`Lý do huỷ: ${i.voidReason}`}</Typography.Text>}
      </Flex>
    </Section>
  );

  const paidPct = i.total ? Math.round((i.paid / i.total) * 1000) / 10 : 0;
  const progress = (
    <Section title="Thanh toán">
      {i.storedStatus === 'draft' || i.storedStatus === 'void' ? (
        <Typography.Text type="secondary">{i.storedStatus === 'draft' ? 'Hoá đơn nháp chưa phát sinh công nợ.' : 'Hoá đơn đã huỷ, không còn khoản phải thu.'}</Typography.Text>
      ) : (
        <Flex vertical gap={8}>
          <Progress percent={paidPct} status={i.status === 'overdue' ? 'exception' : i.due === 0 ? 'success' : 'normal'} format={() => `${formatNumber(paidPct, paidPct % 1 ? 1 : 0)}%`} />
          <Descriptions
            column={1}
            size="small"
            items={[
              { key: 'paid', label: 'Đã thu', children: <Amount value={i.paid} /> },
              { key: 'due', label: 'Còn phải thu', children: <span style={{ ...tabular, color: i.status === 'overdue' ? AMOUNT_NEGATIVE : undefined, fontWeight: 600 }}>{i.due ? formatMoney(i.due) : '—'}</span> },
              {
                key: 'dueDate',
                label: 'Hạn thanh toán',
                children: (
                  <span style={tabular}>
                    {formatDate(i.dueDate)}
                    {i.status === 'overdue' && <Typography.Text type="danger">{` · quá hạn ${i.overdueDays} ngày`}</Typography.Text>}
                  </span>
                ),
              },
            ]}
          />
        </Flex>
      )}
    </Section>
  );

  const payments = (
    <Section title="Lịch sử thanh toán">
      {i.payments.length ? (
        <Flex vertical gap={8}>
          {[...i.payments].sort((a, b) => b.at.localeCompare(a.at)).map((p) => (
            <Flex key={p.id} justify="space-between" gap={8} align="start">
              <div style={{ minWidth: 0 }}>
                <Typography.Text>{formatDateTime(p.at)}</Typography.Text>
                <div><Typography.Text type="secondary">{[p.method, p.reference].filter(Boolean).join(' · ')}</Typography.Text></div>
              </div>
              <Amount value={p.amount} strong />
            </Flex>
          ))}
        </Flex>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thanh toán" />
      )}
    </Section>
  );

  const history = (
    <Section title="Lịch sử thao tác">
      <Timeline
        items={[...i.events].sort((a, b) => b.at.localeCompare(a.at)).map((e) => ({
          key: e.id,
          color: e.action.startsWith('Huỷ') ? 'gray' : e.action.startsWith('Ghi nhận') ? 'green' : 'blue',
          content: (
            <>
              <div><Typography.Text type="secondary" style={{ fontSize: 12 }}>{formatDateTime(e.at)}</Typography.Text></div>
              <Typography.Text strong>{e.action}</Typography.Text>
              <div><Typography.Text type="secondary">{[e.detail, e.actor].filter(Boolean).join(' · ')}</Typography.Text></div>
            </>
          ),
        }))}
      />
    </Section>
  );

  return (
    <>
      <PageContainer
        title={title}
        status={<StatusTag def={INVOICE_STATUS[i.status]} />}
        subtitle={`${i.customerName} · ${tenant.name}`}
        breadcrumb={breadcrumb(title)}
        onBack={toList}
        actions={
          <>
            {cancellable && <Button danger onClick={() => setCancelOpen(true)}>Huỷ hoá đơn</Button>}
            {canPay && <Button type="primary" icon={<DollarOutlined />} onClick={() => setPayOpen(true)}>Ghi nhận thanh toán</Button>}
          </>
        }
        actionsMobile={
          mobileMenu.length ? (
            <Dropdown menu={{ items: mobileMenu, onClick: ({ key }) => (key === 'pay' ? setPayOpen(true) : setCancelOpen(true)) }} trigger={['click']}>
              <Button icon={<MoreOutlined />} aria-label="Thao tác hoá đơn" />
            </Dropdown>
          ) : null
        }
      >
        <Row gutter={[device.mobile ? 16 : 24, device.mobile ? 16 : 24]}>
          <Col xs={24} xl={16}>{doc}</Col>
          <Col xs={24} xl={8}>
            <Flex vertical gap={device.mobile ? 16 : 24}>
              {progress}
              {payments}
              {history}
            </Flex>
          </Col>
        </Row>
      </PageContainer>
      <PaymentModal
        open={payOpen}
        invoice={i}
        fullWidth={device.mobile}
        onClose={() => setPayOpen(false)}
        onRecorded={(next) => {
          message.success(`Đã ghi nhận thanh toán cho hoá đơn ${title}`);
          setPayOpen(false);
          setInvoice(next);
          void load();
        }}
      />
      <ReasonConfirmModal
        open={cancelOpen}
        title={`Huỷ hoá đơn ${title}?`}
        description="Hoá đơn sẽ chuyển sang trạng thái Đã huỷ và không còn tính vào công nợ. Thao tác này không hoàn tác được."
        reasons={CANCEL_REASONS}
        noteRequiredFor="other"
        okText="Huỷ hoá đơn"
        cancelText="Không huỷ"
        onConfirm={doCancel}
        onCancel={() => setCancelOpen(false)}
      />
    </>
  );
}

interface PaymentModalProps {
  open: boolean;
  invoice: InvoiceView;
  fullWidth: boolean;
  onClose: () => void;
  onRecorded: (i: InvoiceView) => void;
}

interface PaymentValues { amount: number; method: PaymentMethod; reference?: string }

/** Records a payment; prefilled with the amount due. Values stay when the service fails; only success closes. */
function PaymentModal({ open, invoice, fullWidth, onClose, onRecorded }: PaymentModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<PaymentValues>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue({ amount: invoice.due, method: 'Chuyển khoản', reference: '' });
  }, [open, invoice.id, invoice.due]);

  const submit = async () => {
    let values: PaymentValues;
    try { values = await form.validateFields(); } catch { return; }
    setBusy(true);
    try {
      onRecorded(await recordPayment(invoice.id, values));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không ghi nhận được thanh toán');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`Ghi nhận thanh toán · ${invoiceTitle(invoice)}`}
      okText="Ghi nhận"
      cancelText="Huỷ"
      okButtonProps={{ loading: busy }}
      onOk={() => void submit()}
      onCancel={onClose}
      width={fullWidth ? '100%' : 520}
      forceRender
    >
      <Typography.Paragraph type="secondary">{`${invoice.customerName} · còn phải thu ${formatMoney(invoice.due)}`}</Typography.Paragraph>
      <Form<PaymentValues> form={form} layout="vertical" requiredMark="optional">
        <Form.Item
          name="amount"
          label="Số tiền"
          rules={[
            { required: true, message: 'Nhập số tiền' },
            {
              validator: (_, v: number | null) =>
                v === null || v === undefined ? Promise.resolve()
                : v <= 0 ? Promise.reject(new Error('Số tiền phải lớn hơn 0'))
                : v > invoice.due ? Promise.reject(new Error(`Không vượt quá số còn phải thu ${formatMoney(invoice.due)}`))
                : Promise.resolve(),
            },
          ]}
        >
          <InputNumber<number>
            style={{ width: '100%' }}
            suffix="₫"
            precision={0}
            formatter={(v) => (v === undefined || v === null ? '' : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'))}
            parser={(v) => {
              const digits = (v ?? '').replace(/[^\d-]/g, '');
              // Empty input stays empty so the "required" rule fires.
              return (digits === '' || digits === '-' ? null : Number(digits)) as number;
            }}
          />
        </Form.Item>
        <Form.Item name="method" label="Hình thức" rules={[{ required: true, message: 'Chọn hình thức' }]}>
          <Select options={METHODS.map((m) => ({ value: m, label: m }))} />
        </Form.Item>
        <Form.Item name="reference" label="Số chứng từ" style={{ marginBottom: 0 }}>
          <Input placeholder="Ví dụ: UNC 1210-001" maxLength={40} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
