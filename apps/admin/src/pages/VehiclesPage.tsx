import { DownloadOutlined, EditOutlined, MoreOutlined, PlusOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons';
import { ASSET_STATUS, DataState, formatNumber, formatPlate, PageContainer, Section, tableStateProps, useConfirm, useDevice, useTenant, type AssetStatus, type DataStatus } from '@staxi/basis';
import { App, Badge, Button, Card, Col, Drawer, Dropdown, Flex, Form, Input, InputNumber, Row, Segmented, Select, Space, Switch, Table, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useState, type Key } from 'react';
import { VEHICLE_TYPES, type Vehicle } from '../mock/vehicles';
import { deleteVehicle, listVehicles, saveVehicle, ServiceError } from '../services/vehicles';

type Filter = AssetStatus | 'all';
interface FormValues { plate: string; type: string; capacityKg?: number; driver?: string; gpsImei?: string; active: boolean }

/** CatalogPage template: master-data CRUD with every data state and a Drawer form. */
export function VehiclesPage() {
  const device = useDevice();
  const { tenant, dirty, setDirty } = useTenant();
  const { message } = App.useApp();
  const { confirmDelete, confirmLeave } = useConfirm();
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [rows, setRows] = useState<Vehicle[]>([]);
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const [selected, setSelected] = useState<Key[]>([]);
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<FormValues>();

  const load = useCallback(async () => {
    setStatus((s) => (s === 'ready' ? 'refreshing' : 'loading'));
    try {
      const data = await listVehicles({ tenantId: tenant.id, search, status: filter });
      setRows(data);
      setStatus(data.length ? 'ready' : search || filter !== 'all' ? 'noResults' : 'empty');
    } catch (e) {
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id, search, filter]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => setSelected([]), [tenant.id]);

  const openForm = (v: Vehicle | 'new') => {
    setEditing(v);
    form.setFieldsValue(v === 'new' ? { plate: '', type: undefined, capacityKg: undefined, driver: undefined, gpsImei: undefined, active: true } : { plate: v.plate, type: v.type, capacityKg: v.capacityKg, driver: v.driver, gpsImei: v.gpsImei, active: v.status !== 'inactive' });
  };
  const closeForm = () => { setEditing(null); setDirty(false); form.resetFields(); };
  /** Closing with unsaved edits asks first (Ở lại / Bỏ thay đổi / Lưu và rời đi). */
  const requestClose = async () => {
    if (!dirty) return closeForm();
    const choice = await confirmLeave({ text: 'Bạn đã sửa thông tin xe nhưng chưa lưu.' });
    if (choice === 'discard') closeForm();
    if (choice === 'save') void submit();
  };

  const submit = async () => {
    let values: FormValues;
    try { values = await form.validateFields(); } catch { return; } // errors are shown on the fields
    setSaving(true);
    try {
      const prev = editing && editing !== 'new' ? editing : undefined;
      await saveVehicle({
        id: prev?.id,
        tenantId: tenant.id,
        plate: formatPlate(values.plate),
        type: values.type,
        capacityKg: values.capacityKg ?? 0,
        driver: values.driver,
        gpsImei: values.gpsImei,
        status: values.active ? (prev?.status === 'maintenance' ? 'maintenance' : 'active') : 'inactive',
      });
      message.success(prev ? `Đã lưu xe ${formatPlate(values.plate)}` : `Đã thêm xe ${formatPlate(values.plate)}`);
      closeForm();
      void load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được xe');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (v: Vehicle) => {
    if (!(await confirmDelete({ object: `xe ${v.plate}`, text: 'Xe sẽ bị xoá khỏi danh mục của chi nhánh này.', okText: 'Xoá xe' }))) return;
    try {
      await deleteVehicle(v.id);
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không xoá được xe ${v.plate}`);
      return;
    }
    message.success(`Đã xoá xe ${v.plate}`);
    if (editing && editing !== 'new' && editing.id === v.id) closeForm();
    void load();
  };

  const stateOptions = {
    status,
    objectName: 'xe',
    query: search || undefined,
    error,
    onRetry: () => void load(),
    onClearFilters: () => { setSearch(''); setSearchText(''); setFilter('all'); },
    emptyActions: <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm xe</Button>,
  };

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Biển số, tài xế" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 280 }} />
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <Segmented<Filter> value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, ...(Object.keys(ASSET_STATUS) as AssetStatus[]).map((k) => ({ value: k, label: ASSET_STATUS[k].label }))]} />
      </div>
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void load()} /></Tooltip>}
    </Flex>
  );

  const actionsFor = (v: Vehicle) => (
    <Space size={0}>
      <Button type="text" icon={<EditOutlined />} aria-label={`Sửa ${v.plate}`} onClick={() => openForm(v)} />
      <Dropdown menu={{ items: [{ key: 'delete', label: 'Xoá', danger: true }], onClick: () => void remove(v) }}>
        <Button type="text" icon={<MoreOutlined />} aria-label={`Thao tác khác cho ${v.plate}`} />
      </Dropdown>
    </Space>
  );

  const table = (
    <Table<Vehicle>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={status === 'ready' || status === 'refreshing' ? rows : []}
      scroll={{ x: true }}
      style={{ marginTop: 12 }}
      rowSelection={{ selectedRowKeys: selected, onChange: setSelected }}
      pagination={{ pageSize: 10, showTotal: (n) => `Tổng ${n} xe`, hideOnSinglePage: true }}
      columns={[
        { title: 'Biển số', dataIndex: 'plate', fixed: 'left', render: (p: string, v) => <a onClick={() => openForm(v)}>{p}</a> },
        { title: 'Loại xe', dataIndex: 'type' },
        { title: 'Tải trọng', dataIndex: 'capacityKg', align: 'right', render: (kg: number) => `${formatNumber(kg)} kg` },
        { title: 'Tài xế', dataIndex: 'driver', responsive: ['lg'], render: (d?: string) => d ?? <Typography.Text type="secondary">—</Typography.Text> },
        { title: 'Trạng thái', dataIndex: 'status', render: (s: AssetStatus) => <Badge status={ASSET_STATUS[s].badge} text={ASSET_STATUS[s].label} /> },
        { title: '', key: 'op', fixed: 'right', width: 96, render: (_, v) => actionsFor(v) },
      ]}
    />
  );

  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((v) => (
            <Card key={v.id} size="small" hoverable onClick={() => openForm(v)}>
              <Flex justify="space-between" align="center">
                <Typography.Text strong>{v.plate}</Typography.Text>
                <Badge status={ASSET_STATUS[v.status].badge} text={ASSET_STATUS[v.status].label} />
              </Flex>
              <Typography.Text type="secondary">{`${v.type} · ${formatNumber(v.capacityKg)} kg · ${v.driver ?? 'chưa có tài xế'}`}</Typography.Text>
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  return (
    <PageContainer
      title="Xe"
      subtitle={`${status === 'ready' ? rows.length : '…'} xe · ${tenant.name}`}
      breadcrumb={[{ title: 'Trang chủ' }, { title: 'Danh mục' }, { title: 'Xe' }]}
      actions={
        <>
          <Button icon={<UploadOutlined />}>Nhập Excel</Button>
          <Button icon={<DownloadOutlined />}>Xuất</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm xe</Button>
        </>
      }
      actionsMobile={<Button type="primary" icon={<PlusOutlined />} aria-label="Thêm xe" onClick={() => openForm('new')} />}
    >
      <Section flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
        {toolbar}
        {device.mobile ? cards : table}
      </Section>
      <Drawer
        open={editing !== null}
        onClose={() => void requestClose()}
        title={editing === 'new' ? 'Thêm xe' : `Sửa xe ${editing?.plate ?? ''}`}
        placement={device.mobile ? 'bottom' : 'right'}
        size={device.mobile ? '88%' : 480}
        destroyOnHidden
        footer={
          <Flex justify="end" gap={8}>
            {editing && editing !== 'new' && <Button danger style={{ marginRight: 'auto' }} onClick={() => void remove(editing)}>Xoá xe</Button>}
            <Button onClick={() => void requestClose()}>Huỷ</Button>
            <Button type="primary" loading={saving} onClick={() => void submit()}>Lưu</Button>
          </Flex>
        }
      >
        <Form<FormValues> form={form} layout="vertical" requiredMark="optional" onValuesChange={() => setDirty(true)}>
          <Form.Item name="plate" label="Biển số" extra="Ví dụ 29H-123.45" rules={[{ required: true, message: 'Nhập biển số' }, { pattern: /^\d{2}[A-Za-z]{1,2}\d?[-\s.]?\d{3}\.?\d{2}$/, message: 'Biển số chưa đúng định dạng' }]}>
            <Input placeholder="29H-123.45" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="type" label="Loại xe" rules={[{ required: true, message: 'Chọn loại xe' }]}>
                <Select placeholder="Chọn" options={VEHICLE_TYPES.map((t) => ({ value: t, label: t }))} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="capacityKg" label="Tải trọng">
                <InputNumber<number> style={{ width: '100%' }} min={0} suffix="kg" formatter={(v) => (v === undefined || v === null ? '' : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'))} parser={(v) => Number((v ?? '').replace(/\./g, '')) || 0} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="driver" label="Tài xế mặc định">
            <Input placeholder="Họ và tên" />
          </Form.Item>
          <Form.Item name="gpsImei" label="Thiết bị GPS (IMEI)" rules={[{ pattern: /^\d{15}$/, message: 'IMEI gồm 15 chữ số' }]}>
            <Input inputMode="numeric" placeholder="15 chữ số" />
          </Form.Item>
          <Form.Item name="active" label="Đang hoạt động" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </PageContainer>
  );
}
