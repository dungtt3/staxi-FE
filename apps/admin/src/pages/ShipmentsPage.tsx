import { ArrowRightOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { DataState, formatDateTime, formatWeight, PageContainer, Section, SHIPMENT_STATUS, tableStateProps, useConfirm, useDevice, useTenant, type ShipmentStatus } from '@staxi/basis';
import { App, Badge, Button, Card, Col, DatePicker, Drawer, Flex, Form, Input, InputNumber, Row, Select, Table, Tooltip, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useListData } from '../hooks/useListData';
import type { Shipment } from '../mock/shipments';
import { listCustomers } from '../services/customers';
import { createShipment, listShipments } from '../services/shipments';

type Filter = ShipmentStatus | 'all';
type Range = [Dayjs | null, Dayjs | null] | null;
interface FormValues { customerId: string; cargo: string; weightKg: number; pickup: string; dropoff: string; plannedAt: Dayjs; hours: number }

/** `navigate('/shipments', { state: CREATE_SHIPMENT })` opens the create Drawer. */
export const CREATE_SHIPMENT = { create: true };

const STATUS_KEYS = Object.keys(SHIPMENT_STATUS) as ShipmentStatus[];

/** ListPage: shipments of the current tenant with search, status and date filters. */
export function ShipmentsPage() {
  const device = useDevice();
  const navigate = useNavigate();
  const location = useLocation();
  const { tenant, dirty, setDirty } = useTenant();
  const { message } = App.useApp();
  const { confirmLeave } = useConfirm();
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [range, setRange] = useState<Range>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<FormValues>();

  const from = range?.[0]?.format('YYYY-MM-DD');
  const to = range?.[1]?.format('YYYY-MM-DD');
  const { rows, status, error, reload } = useListData(
    () => listShipments({ tenantId: tenant.id, search, status: filter, from, to }),
    [tenant.id, search, filter, from, to],
    !!search || filter !== 'all' || !!from || !!to,
  );
  const customers = useListData(() => listCustomers({ tenantId: tenant.id, status: 'active' }), [tenant.id], false);

  const openForm = () => {
    setCreating(true);
    form.setFieldsValue({ customerId: undefined, cargo: '', weightKg: undefined, pickup: '', dropoff: '', plannedAt: undefined, hours: 4 });
  };
  useEffect(() => {
    if ((location.state as typeof CREATE_SHIPMENT | null)?.create) {
      openForm();
      navigate('.', { replace: true, state: null });
    }
    // Runs only when arriving with the create flag.
  }, [location.state]);

  const closeForm = () => { setCreating(false); setDirty(false); form.resetFields(); };
  const requestClose = async () => {
    if (!dirty) return closeForm();
    const choice = await confirmLeave({ text: 'Bạn đã nhập thông tin chuyến nhưng chưa lưu.' });
    if (choice === 'discard') closeForm();
    if (choice === 'save') void submit();
  };

  const submit = async () => {
    let values: FormValues;
    try { values = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const created = await createShipment({
        tenantId: tenant.id,
        customerId: values.customerId,
        cargo: values.cargo.trim(),
        weightKg: values.weightKg,
        pickup: values.pickup.trim(),
        dropoff: values.dropoff.trim(),
        plannedAt: values.plannedAt.format('YYYY-MM-DDTHH:mm:ssZ'),
        hours: values.hours,
      });
      message.success(`Đã tạo chuyến ${created.code}`);
      closeForm();
      void reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tạo được chuyến');
    } finally {
      setSaving(false);
    }
  };

  const clearFilters = () => { setSearch(''); setSearchText(''); setFilter('all'); setRange(null); };
  const open = (s: Shipment) => navigate(`/shipments/${s.id}`);

  const stateOptions = {
    status,
    objectName: 'chuyến hàng',
    query: search || undefined,
    error,
    onRetry: () => void reload(),
    onClearFilters: clearFilters,
    emptyActions: <Button type="primary" icon={<PlusOutlined />} onClick={openForm}>Tạo chuyến</Button>,
  };

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Mã chuyến, khách hàng, biển số" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 280 }} />
      <Select<Filter>
        value={filter}
        onChange={setFilter}
        aria-label="Trạng thái"
        style={{ width: device.mobile ? '100%' : 200 }}
        options={[{ value: 'all', label: 'Tất cả trạng thái' }, ...STATUS_KEYS.map((k) => ({ value: k, label: <Badge status={SHIPMENT_STATUS[k].badge} text={SHIPMENT_STATUS[k].label} /> }))]}
      />
      <DatePicker.RangePicker value={range} onChange={(v) => setRange(v)} format="DD/MM/YYYY" placeholder={['Từ ngày', 'Đến ngày']} allowEmpty={[true, true]} style={{ width: device.mobile ? '100%' : 260 }} />
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void reload()} /></Tooltip>}
    </Flex>
  );

  const table = (
    <Table<Shipment>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={status === 'ready' || status === 'refreshing' ? rows : []}
      scroll={{ x: true }}
      style={{ marginTop: 12 }}
      onRow={(s) => ({ onClick: () => open(s), style: { cursor: 'pointer' } })}
      pagination={{ pageSize: 10, showTotal: (n) => `Tổng ${n} chuyến`, hideOnSinglePage: true }}
      columns={[
        { title: 'Mã chuyến', dataIndex: 'code', fixed: 'left', render: (code: string, s) => <Link to={`/shipments/${s.id}`} onClick={(e) => e.stopPropagation()}>{code}</Link> },
        { title: 'Khách hàng', dataIndex: 'customerName', ellipsis: true },
        { title: 'Lộ trình', key: 'route', responsive: ['xl'], ellipsis: true, render: (_, s) => `${s.pickup} → ${s.dropoff}` },
        { title: 'Khối lượng', dataIndex: 'weightKg', align: 'right', render: (kg: number) => formatWeight(kg) },
        { title: 'Xe', dataIndex: 'plate', responsive: ['lg'], render: (p?: string) => p ?? <Typography.Text type="secondary">Chưa gán</Typography.Text> },
        { title: 'Lấy hàng', dataIndex: 'plannedAt', render: (at: string) => formatDateTime(at) },
        { title: 'Trạng thái', dataIndex: 'status', render: (st: ShipmentStatus) => <Badge status={SHIPMENT_STATUS[st].badge} text={SHIPMENT_STATUS[st].label} /> },
      ]}
    />
  );

  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((s) => (
            <Card key={s.id} size="small" hoverable onClick={() => open(s)}>
              <Flex justify="space-between" align="center">
                <Typography.Text strong>{s.code}</Typography.Text>
                <Badge status={SHIPMENT_STATUS[s.status].badge} text={SHIPMENT_STATUS[s.status].label} />
              </Flex>
              <div><Typography.Text>{s.customerName}</Typography.Text></div>
              <Typography.Text type="secondary" ellipsis style={{ display: 'block' }}>
                {s.pickup} <ArrowRightOutlined /> {s.dropoff}
              </Typography.Text>
              <Typography.Text type="secondary">{`${formatDateTime(s.plannedAt)} · ${formatWeight(s.weightKg)} · ${s.plate ?? 'chưa gán xe'}`}</Typography.Text>
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  return (
    <>
      <PageContainer
        title="Chuyến hàng"
        subtitle={`${status === 'ready' ? rows.length : '…'} chuyến · ${tenant.name}`}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Chuyến hàng' }]}
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={openForm}>Tạo chuyến</Button>}
        actionsMobile={<Button type="primary" icon={<PlusOutlined />} aria-label="Tạo chuyến" onClick={openForm} />}
      >
        <Section flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
          {toolbar}
          {device.mobile ? cards : table}
        </Section>
      </PageContainer>
      <Drawer
        open={creating}
        onClose={() => void requestClose()}
        title="Tạo chuyến"
        placement={device.mobile ? 'bottom' : 'right'}
        size={device.mobile ? '88%' : 520}
        destroyOnHidden
        footer={
          <Flex justify="end" gap={8}>
            <Button onClick={() => void requestClose()}>Huỷ</Button>
            <Button type="primary" loading={saving} onClick={() => void submit()}>Tạo chuyến</Button>
          </Flex>
        }
      >
        <Form<FormValues> form={form} layout="vertical" requiredMark="optional" onValuesChange={() => setDirty(true)}>
          <Form.Item name="customerId" label="Khách hàng" rules={[{ required: true, message: 'Chọn khách hàng' }]}>
            <Select
              showSearch={{ optionFilterProp: 'label' }}
              placeholder="Chọn khách hàng"
              loading={customers.status === 'loading'}
              options={customers.rows.map((c) => ({ value: c.id, label: c.name }))}
              notFoundContent={customers.status === 'loading' ? 'Đang tải…' : 'Chi nhánh chưa có khách hàng đang giao dịch'}
            />
          </Form.Item>
          <Form.Item name="cargo" label="Hàng hoá" rules={[{ required: true, whitespace: true, message: 'Nhập hàng hoá' }]}>
            <Input placeholder="Ví dụ: Thép cuộn" />
          </Form.Item>
          <Form.Item name="pickup" label="Điểm lấy hàng" rules={[{ required: true, whitespace: true, message: 'Nhập điểm lấy hàng' }]}>
            <Input placeholder="Địa chỉ kho / cảng" />
          </Form.Item>
          <Form.Item name="dropoff" label="Điểm giao hàng" rules={[{ required: true, whitespace: true, message: 'Nhập điểm giao hàng' }]}>
            <Input placeholder="Địa chỉ người nhận" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="weightKg" label="Khối lượng" rules={[{ required: true, message: 'Nhập khối lượng' }]}>
                <InputNumber<number> style={{ width: '100%' }} min={1} suffix="kg" formatter={(v) => (v === undefined || v === null ? '' : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'))} parser={(v) => Number((v ?? '').replace(/\./g, '')) || 0} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="hours" label="Thời gian giao" rules={[{ required: true, message: 'Nhập số giờ' }]}>
                <InputNumber<number> style={{ width: '100%' }} min={1} max={96} suffix="giờ" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="plannedAt" label="Thời gian lấy hàng" rules={[{ required: true, message: 'Chọn thời gian lấy hàng' }]}>
            <DatePicker showTime={{ format: 'HH:mm' }} format="DD/MM/YYYY HH:mm" style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
