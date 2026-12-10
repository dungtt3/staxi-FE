import { ArrowDownOutlined, ArrowUpOutlined, CopyOutlined, DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import { Amount, DataState, EMPTY_VALUE, formatMoney, PageContainer, Section, tableStateProps, useDevice, useTenant, WALLET_TX_STATUS, type DataStatus } from '@staxi/basis';
import { Alert, App, Badge, Button, Card, Col, DatePicker, Descriptions, Drawer, Flex, Form, Input, InputNumber, Modal, QRCode, Row, Select, Steps, Table, Tag, theme, Tooltip, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useListData } from '../hooks/useListData';
import { ServiceError } from '../services/common';
import {
  getTransaction,
  getWallet,
  listTransactions,
  MOCK_OTP,
  OTP_ERROR_CODE,
  requestWithdrawal,
  statementCsv,
  tenantDateTime,
  WALLET_TX_TYPE,
  withdrawError,
  WITHDRAW_MIN,
  withdrawQuote,
  type WalletSummary,
  type WalletTx,
  type WalletTxType,
  type WalletTxView,
} from '../services/wallet';

/** While a withdrawal is processing, the page asks the service again this often. */
export const WALLET_POLL_MS = 3_000;
const tabular = { fontVariantNumeric: 'tabular-nums' } as const;
type TypeFilter = WalletTxType | 'all';
const TYPE_KEYS = Object.keys(WALLET_TX_TYPE) as WalletTxType[];

/** Copies `text`; reports success or failure (no clipboard, permission denied). `label` is used as written ("mã GD"). */
function CopyButton({ text, label }: { text: string; label: string }) {
  const { message } = App.useApp();
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      message.success(`Đã sao chép ${label}`);
    } catch {
      message.error(`Không sao chép được ${label}, hãy chọn và sao chép thủ công`);
    }
  };
  return (
    <Tooltip title="Sao chép">
      <Button type="text" size="small" icon={<CopyOutlined />} aria-label={`Sao chép ${label}`} onClick={() => void copy()} />
    </Tooltip>
  );
}

/** Signed wallet amount: `+` green-8, `−` red-7, zero "—". */
function TxAmount({ value }: { value: number }) {
  return value === 0 ? <span style={tabular}>{EMPTY_VALUE}</span> : <Amount value={value} signed />;
}

const TypeTag = ({ type }: { type: WalletTxType }) => <Tag color={WALLET_TX_TYPE[type].color} style={{ marginInlineEnd: 0 }}>{WALLET_TX_TYPE[type].label}</Tag>;
const StatusBadge = ({ tx }: { tx: WalletTx }) => <Badge status={WALLET_TX_STATUS[tx.status].badge} text={WALLET_TX_STATUS[tx.status].label} />;

/** Downloads text as a UTF-8 file (BOM so spreadsheet apps read Vietnamese). */
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** WalletPage: balance first (available, on hold, credit line) with top-up and withdrawal, then the transaction history. */
export function WalletPage() {
  const device = useDevice();
  const { tenant } = useTenant();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [wallet, setWallet] = useState<WalletSummary>();
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [month, setMonth] = useState<Dayjs | null>(null);
  const seq = useRef(0);
  /** Codes of withdrawals this page submitted and is waiting on. */
  const watching = useRef(new Set<string>());
  /** Pending withdrawal codes of the last summary (a code leaving it reloads the history). */
  const prevPending = useRef<string[]>([]);

  /** `fresh` (tenant changed) shows `loading`, so another tenant's balances are never shown as current. */
  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    setStatus((s) => (!fresh && (s === 'ready' || s === 'refreshing') ? 'refreshing' : 'loading'));
    try {
      const data = await getWallet(tenant.id);
      if (n !== seq.current) return;
      setWallet(data);
      setStatus('ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id]);
  useEffect(() => {
    watching.current.clear();
    prevPending.current = [];
    setTopUpOpen(false);
    setWithdrawOpen(false);
    void load(true);
  }, [load]);

  const monthKey = month?.format('YYYY-MM');
  const history = useListData(
    () => listTransactions({ tenantId: tenant.id, type, month: monthKey, search }),
    [tenant.id, type, monthKey, search],
    !!search || type !== 'all' || !!monthKey,
  );
  const { reload: reloadHistory } = history;
  /** Rows on screen: none while loading another filter or after an error (old rows are never shown as current). */
  const rows = history.status === 'ready' || history.status === 'refreshing' ? history.rows : [];

  const refresh = useCallback(() => {
    void load();
    void reloadHistory();
  }, [load, reloadHistory]);

  const w = status === 'ready' || status === 'refreshing' ? wallet : undefined;

  // Withdrawals settle on the service side: poll the summary (not the history) while one is processing.
  // When one leaves `pending`, reload the history once and report the outcome of the ones this page submitted.
  const pendingCodes = w?.pending.map((t) => t.code).join(',') ?? '';
  useEffect(() => {
    if (!w) return;
    const current = w.pending.map((t) => t.code);
    const left = prevPending.current.filter((c) => !current.includes(c));
    prevPending.current = current;
    if (left.length) void reloadHistory();
    for (const code of [...watching.current]) {
      if (current.includes(code)) continue;
      watching.current.delete(code);
      void getTransaction(w.tenantId, code).then((t) => {
        if (t?.status === 'failed') message.error(`Lệnh rút ${code} thất bại, tiền đã hoàn về số dư khả dụng`);
        else if (t?.status === 'success') message.success(`Lệnh rút ${code} đã hoàn tất`);
      });
    }
    if (!pendingCodes) return;
    const id = setInterval(() => void load(), WALLET_POLL_MS);
    return () => clearInterval(id);
  }, [w, pendingCodes, load, reloadHistory]);

  const clearFilters = () => { setSearch(''); setSearchText(''); setType('all'); setMonth(null); };
  const exportStatement = () => {
    const name = `sao-ke-${tenant.id}${monthKey ? `-${monthKey}` : ''}.csv`;
    download(name, statementCsv(rows), 'text/csv;charset=utf-8');
    message.success(`Đã xuất sao kê ${rows.length} giao dịch`);
  };

  const gutter: [number, number] = device.mobile ? [12, 16] : [24, 16];
  const balance = (
    <DataState status={status} objectName="số dư ví" error={error} onRetry={() => void load()}>
      {w && (
        <Flex vertical gap={16}>
          <Row gutter={gutter} align="bottom">
            <Col xs={24} md={10}>
              <Typography.Text type="secondary">Số dư khả dụng</Typography.Text>
              <div aria-label="Số dư khả dụng" style={{ ...tabular, fontSize: device.mobile ? 28 : 34, fontWeight: 600, lineHeight: 1.25, whiteSpace: 'nowrap' }}>{formatMoney(w.available)}</div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {'Số dư ghi sổ '}<span aria-label="Số dư ghi sổ" style={tabular}>{formatMoney(w.settled)}</span>
              </Typography.Text>
            </Col>
            <Col xs={12} md={7}>
              <Typography.Text type="secondary">Tạm giữ</Typography.Text>
              <div aria-label="Tạm giữ" style={{ ...tabular, fontSize: token.fontSizeHeading4, fontWeight: 600, whiteSpace: 'nowrap' }}>{w.onHold ? formatMoney(w.onHold) : EMPTY_VALUE}</div>
            </Col>
            <Col xs={12} md={7}>
              <Typography.Text type="secondary">Hạn mức tín dụng</Typography.Text>
              <div aria-label="Hạn mức tín dụng" style={{ ...tabular, fontSize: token.fontSizeHeading4, fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(w.creditLine)}</div>
            </Col>
          </Row>
          {w.pending.map((t) => (
            <Alert
              key={t.id}
              type="info"
              showIcon
              title={`Lệnh rút ${t.code} đang xử lý · ${formatMoney(-t.amount)} đang tạm giữ`}
              description="Số dư ghi sổ chỉ thay đổi khi ngân hàng xác nhận chuyển tiền thành công."
            />
          ))}
          <Flex gap={8} wrap>
            <Button type="primary" icon={<ArrowDownOutlined />} onClick={() => setTopUpOpen(true)} block={device.mobile} style={device.mobile ? { flex: 1 } : undefined}>Nạp tiền</Button>
            <Button icon={<ArrowUpOutlined />} onClick={() => setWithdrawOpen(true)} disabled={w.available < WITHDRAW_MIN} block={device.mobile} style={device.mobile ? { flex: 1 } : undefined}>Rút tiền</Button>
          </Flex>
        </Flex>
      )}
    </DataState>
  );

  const stateOptions = { status: history.status, objectName: 'giao dịch', query: search || undefined, error: history.error, onRetry: () => void reloadHistory(), onClearFilters: clearFilters };
  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Mã GD, nội dung" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 260 }} />
      <Select<TypeFilter>
        value={type}
        onChange={setType}
        aria-label="Loại giao dịch"
        style={{ width: device.mobile ? 'calc(50% - 4px)' : 160 }}
        options={[{ value: 'all', label: 'Tất cả loại' }, ...TYPE_KEYS.map((k) => ({ value: k, label: WALLET_TX_TYPE[k].label }))]}
      />
      <DatePicker picker="month" value={month} onChange={setMonth} format="MM/YYYY" placeholder="Tháng" aria-label="Tháng" style={{ width: device.mobile ? 'calc(50% - 4px)' : 140 }} />
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={refresh} /></Tooltip>}
    </Flex>
  );

  const code = (t: WalletTx) => (
    <Flex align="center" gap={2} style={{ whiteSpace: 'nowrap' }}>
      <span style={tabular}>{t.code}</span>
      <CopyButton text={t.code} label="mã GD" />
    </Flex>
  );
  const table = (
    <Table<WalletTxView>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={rows}
      scroll={{ x: 760 }}
      style={{ marginTop: 12 }}
      pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
      columns={[
        { title: 'Thời gian', dataIndex: 'at', width: 150, render: (at: string) => <span style={{ ...tabular, whiteSpace: 'nowrap' }}>{tenantDateTime(at)}</span> },
        { title: 'Mã GD', dataIndex: 'code', width: 130, responsive: ['xl'], render: (_: string, t) => code(t) },
        { title: 'Loại', dataIndex: 'type', width: 96, render: (k: WalletTxType) => <TypeTag type={k} /> },
        { title: 'Nội dung', dataIndex: 'description', ellipsis: { showTitle: true } },
        { title: 'Số tiền', dataIndex: 'amount', align: 'right', width: 150, render: (v: number) => <TxAmount value={v} /> },
        { title: 'Số dư sau', dataIndex: 'balanceAfter', align: 'right', width: 150, responsive: ['xl'], render: (v: number) => <Amount value={v} /> },
        { title: 'Trạng thái', dataIndex: 'status', width: 130, render: (_: string, t) => <StatusBadge tx={t} /> },
      ]}
    />
  );
  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((t) => (
            <Card key={t.id} size="small" aria-label={`Giao dịch ${t.code}`}>
              <Flex justify="space-between" align="center" gap={8}>
                <Flex align="center" gap={8} style={{ minWidth: 0 }}><TypeTag type={t.type} />{code(t)}</Flex>
                <TxAmount value={t.amount} />
              </Flex>
              <Typography.Paragraph style={{ margin: '4px 0' }}>{t.description}</Typography.Paragraph>
              {line('Thời gian', <span style={tabular}>{tenantDateTime(t.at)}</span>)}
              {line('Số dư sau', <Amount value={t.balanceAfter} />)}
              {line('Trạng thái', <StatusBadge tx={t} />)}
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  const exportButton = (
    <Button icon={<DownloadOutlined />} onClick={exportStatement} disabled={!rows.length} aria-label="Xuất sao kê">
      {device.mobile ? undefined : 'Xuất sao kê'}
    </Button>
  );

  return (
    <>
      <PageContainer
        title="Ví"
        subtitle={w ? `${w.walletNo} · ${tenant.name}` : tenant.name}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Ví' }]}
      >
        <Section title="Số dư" extra={<Tooltip title="Làm mới"><Button type="text" icon={<ReloadOutlined />} aria-label="Làm mới số dư" onClick={refresh} /></Tooltip>}>
          {balance}
        </Section>
        <Section
          title="Lịch sử giao dịch"
          extra={exportButton}
          flush={!device.mobile}
          plain={device.mobile}
          style={device.mobile ? { background: 'transparent' } : undefined}
        >
          {toolbar}
          {device.mobile ? cards : table}
          {!device.mobile && <div style={{ height: 8 }} />}
        </Section>
      </PageContainer>
      <Drawer
        open={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        title="Nạp tiền vào ví"
        placement={device.mobile ? 'bottom' : 'right'}
        size={device.mobile ? '88%' : 440}
        destroyOnHidden
      >
        {w && <TopUp wallet={w} />}
      </Drawer>
      {w && (
        <WithdrawModal
          open={withdrawOpen}
          wallet={w}
          fullWidth={device.mobile}
          onClose={() => setWithdrawOpen(false)}
          onRequested={(t) => {
            setWithdrawOpen(false);
            watching.current.add(t.code);
            message.info(`Đã gửi lệnh rút ${t.code} · Đang xử lý`);
            refresh();
          }}
        />
      )}
    </>
  );
}

/** Transfer details with a copy button each, plus the VietQR code (mock payload). */
function TopUp({ wallet }: { wallet: WalletSummary }) {
  const t = wallet.topUp;
  const row = (label: string, value: string, copyLabel: string, strong?: boolean) => ({
    key: label,
    label,
    children: (
      <Flex justify="space-between" align="center" gap={8}>
        <Typography.Text strong={strong} style={{ ...tabular, wordBreak: 'break-word' }}>{value}</Typography.Text>
        <CopyButton text={value} label={copyLabel} />
      </Flex>
    ),
  });
  return (
    <Flex vertical gap={16}>
      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
        Chuyển khoản tới tài khoản dưới đây và ghi đúng nội dung. Số dư được cộng khi nền tảng nhận được tiền.
      </Typography.Paragraph>
      <Flex vertical align="center" gap={8}>
        <QRCode value={t.qr} size={180} aria-label="Mã VietQR nạp tiền" />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>Quét bằng ứng dụng ngân hàng (VietQR)</Typography.Text>
      </Flex>
      <Descriptions
        column={1}
        size="small"
        bordered
        styles={{ label: { width: 130 } }}
        items={[row('Ngân hàng', t.bank, 'tên ngân hàng'), row('Số tài khoản', t.accountNo, 'số tài khoản', true), row('Chủ tài khoản', t.accountName, 'tên chủ tài khoản'), row('Nội dung chuyển khoản', t.note, 'nội dung chuyển khoản', true)]}
      />
      <Alert type="warning" showIcon title="Ghi sai nội dung chuyển khoản sẽ làm chậm việc cộng tiền vào ví." />
    </Flex>
  );
}

interface WithdrawModalProps {
  open: boolean;
  wallet: WalletSummary;
  fullWidth: boolean;
  onClose: () => void;
  onRequested: (t: WalletTx) => void;
}

interface WithdrawValues { amount: number | null; otp?: string }

const moneyInput = {
  style: { width: '100%' },
  suffix: '₫',
  precision: 0,
  formatter: (v: number | string | undefined) => (v === undefined || v === null ? '' : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.')),
  // Empty input stays empty so the "required" error fires.
  parser: (v: string | undefined) => {
    const digits = (v ?? '').replace(/[^\d-]/g, '');
    return (digits === '' || digits === '-' ? null : Number(digits)) as number;
  },
};

/**
 * Withdrawal in three steps: amount (live fee and net) → confirm (amount, fee, net, destination, ETA) → OTP.
 * Balances are not touched here: the page reloads them from the service after the request is accepted.
 * A wrong OTP is a field error; any other service error keeps the Modal open.
 */
function WithdrawModal({ open, wallet, fullWidth, onClose, onRequested }: WithdrawModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<WithdrawValues>();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const amount = Form.useWatch('amount', form);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    setStep(0);
  }, [open]);

  const valid = typeof amount === 'number' && !withdrawError(amount, wallet.available);
  const quote = valid ? withdrawQuote(wallet.tenantId, amount) : undefined;

  const next = async () => {
    if (step === 0) {
      try { await form.validateFields(['amount']); } catch { return; }
      setStep(1);
    } else if (step === 1) {
      setStep(2);
    } else {
      let values: WithdrawValues;
      try { values = await form.validateFields(['amount', 'otp']); } catch { return; }
      setBusy(true);
      try {
        onRequested(await requestWithdrawal(wallet.tenantId, values.amount ?? 0, values.otp ?? ''));
      } catch (e) {
        if (e instanceof ServiceError && e.code === OTP_ERROR_CODE) form.setFields([{ name: 'otp', errors: [e.message] }]);
        else message.error(e instanceof Error ? e.message : 'Không gửi được lệnh rút tiền');
      } finally {
        setBusy(false);
      }
    }
  };

  const summary = quote && (
    <Descriptions
      column={1}
      size="small"
      bordered
      items={[
        { key: 'amount', label: 'Số tiền rút', children: <Amount value={quote.amount} strong /> },
        { key: 'fee', label: 'Phí (0,05%, tối thiểu 5.500 ₫)', children: <Amount value={quote.fee} /> },
        { key: 'net', label: 'Thực nhận', children: <Amount value={quote.net} strong /> },
        { key: 'dest', label: 'Tài khoản nhận', children: `${quote.destination.bank} · ${quote.destination.accountNo} · ${quote.destination.accountName}` },
        { key: 'eta', label: 'Dự kiến nhận', children: quote.eta },
      ]}
    />
  );

  const okText = ['Tiếp tục', 'Xác nhận', 'Rút tiền'][step];
  return (
    <Modal
      open={open}
      title="Rút tiền về tài khoản"
      onCancel={onClose}
      width={fullWidth ? '100%' : 560}
      forceRender
      footer={
        <Flex justify="end" gap={8}>
          {step > 0 ? <Button onClick={() => setStep(step - 1)} disabled={busy}>Quay lại</Button> : <Button onClick={onClose}>Huỷ</Button>}
          <Button type="primary" loading={busy} onClick={() => void next()}>{okText}</Button>
        </Flex>
      }
    >
      <Steps size="small" current={step} style={{ marginBottom: 16 }} items={[{ title: 'Số tiền' }, { title: 'Xác nhận' }, { title: 'OTP' }]} />
      <Form<WithdrawValues> form={form} layout="vertical" requiredMark="optional">
        <div style={{ display: step === 0 ? undefined : 'none' }}>
          <Typography.Paragraph type="secondary">{`Số dư khả dụng ${formatMoney(wallet.available)} · tối thiểu ${formatMoney(WITHDRAW_MIN)}`}</Typography.Paragraph>
          <Form.Item
            name="amount"
            label="Số tiền rút"
            rules={[
              { required: true, message: 'Nhập số tiền rút' },
              { validator: (_, v: number | null | undefined) => { const err = v === null || v === undefined ? undefined : withdrawError(v, wallet.available); return err ? Promise.reject(new Error(err)) : Promise.resolve(); } },
            ]}
          >
            <InputNumber<number> {...moneyInput} aria-label="Số tiền rút" />
          </Form.Item>
          {line('Phí rút tiền', quote ? <Amount value={quote.fee} /> : EMPTY_VALUE)}
          {line('Thực nhận', quote ? <Amount value={quote.net} strong /> : EMPTY_VALUE)}
          {line('Tài khoản nhận', `${wallet.payout.bank} · ${wallet.payout.accountNo}`)}
        </div>
        {step === 1 && summary}
        {step === 2 && (
          <>
            {summary}
            <Form.Item
              name="otp"
              label="Mã OTP"
              style={{ marginTop: 16, marginBottom: 8 }}
              rules={[{ required: true, message: 'Nhập mã OTP' }, { len: 6, message: 'Mã OTP gồm 6 chữ số' }]}
              extra={`Môi trường thử: mã OTP ${MOCK_OTP}`}
            >
              <Input.OTP length={6} aria-label="Mã OTP" />
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}

function line(label: string, value: ReactNode) {
  return (
    <Flex justify="space-between" gap={8} style={{ marginBottom: 4 }}>
      <Typography.Text type="secondary">{label}</Typography.Text>
      <span style={{ textAlign: 'right' }}>{value}</span>
    </Flex>
  );
}
