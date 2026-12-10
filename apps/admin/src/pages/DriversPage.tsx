import { EditOutlined, MoreOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { DataState, DRIVER_STATUS, formatDate, PageContainer, Section, tableStateProps, useConfirm, useDevice, useTenant, type DriverStatus } from '@staxi/basis';
import { App, Badge, Button, Card, Col, DatePicker, Drawer, Dropdown, Flex, Form, Input, Row, Segmented, Select, Space, Table, Tooltip, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useListData } from '../hooks/useListData';
import { LICENSE_CLASSES, type Driver } from '../mock/drivers';
import { MOCK_TODAY } from '../mock/shipments';
import { deleteDriver, listDrivers, saveDriver } from '../services/drivers';
import { listVehicles } from '../services/vehicles';

type Filter = DriverStatus | 'all';
interface FormValues { name: string; phone: string; licenseNo: string; licenseClass: string; licenseExpiry: Dayjs; vehicleId?: string; status: DriverStatus }

/** Licence expiry with a warning word when it is close or past (colour is never the only signal). */
function LicenseExpiry({ date }: { date: string }) {
  const days = dayjs(date).diff(dayjs(MOCK_TODAY), 'day');
  if (days < 0) return <Typography.Text type="danger">{`${formatDate(date)} · đã hết hạn`}</Typography.Text>;
  if (days <= 60) return <Typography.Text type="warning">{`${formatDate(date)} · sắp hết hạn`}</Typography.Text>;
  return <>{formatDate(date)}</>;
}

/** CatalogPage: drivers of the current tenant. */
export function DriversPage() {
  const device = useDevice();
  const { tenant, dirty, setDirty } = useTenant();
  const { message } = App.useApp();
  const { confirmDelete, confirmLeave } = useConfirm();
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Driver | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<FormValues>();

  const { rows, status, error, reload } = useListData(
    () => listDrivers({ tenantId: tenant.id, search, status: filter }),
    [tenant.id, search, filter],
    !!search || filter !== 'all',
  );
  const vehicles = useListData(() => listVehicles({ tenantId: tenant.id }), [tenant.id], false);
  const plateOf = (id?: string) => vehicles.rows.find((v) => v.id === id)?.plate;

  const openForm = (d: Driver | 'new') => {
    setEditing(d);
    form.setFieldsValue(
      d === 'new'
        ? { name: '', phone: '', licenseNo: '', licenseClass: undefined, licenseExpiry: undefined, vehicleId: undefined, status: 'available' }
        : { name: d.name, phone: d.phone, licenseNo: d.licenseNo, licenseClass: d.licenseClass, licenseExpiry: dayjs(d.licenseExpiry), vehicleId: d.vehicleId, status: d.status },
    );
  };
  const closeForm = () => { setEditing(null); setDirty(false); form.resetFields(); };
  const requestClose = async () => {
    if (!dirty) return closeForm();
    const choice = await confirmLeave({ text: 'Bạn đã sửa thông tin tài xế nhưng chưa lưu.' });
    if (choice === 'discard') closeForm();
    if (choice === 'save') void submit();
  };

  const submit = async () => {
    let values: FormValues;
    try { values = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const prev = editing && editing !== 'new' ? editing : undefined;
      await saveDriver({
        id: prev?.id,
        tenantId: tenant.id,
        name: values.name.trim(),
        phone: values.phone.replace(/\s/g, ''),
        licenseNo: values.licenseNo.trim(),
        licenseClass: values.licenseClass,
        licenseExpiry: values.licenseExpiry.format('YYYY-MM-DD'),
        vehicleId: values.vehicleId,
        status: values.status,
      });
      message.success(prev ? `Đã lưu tài xế ${values.name}` : `Đã thêm tài xế ${values.name}`);
      closeForm();
      void reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được tài xế');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (d: Driver) => {
    if (!(await confirmDelete({ object: `tài xế ${d.name}`, text: 'Tài xế sẽ bị xoá khỏi danh mục của chi nhánh này.', okText: 'Xoá tài xế' }))) return;
    try {
      await deleteDriver(d.id);
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không xoá được tài xế ${d.name}`);
      return;
    }
    message.success(`Đã xoá tài xế ${d.name}`);
    if (editing && editing !== 'new' && editing.id === d.id) closeForm();
    void reload();
  };

  const stateOptions = {
    status,
    objectName: 'tài xế',
    query: search || undefined,
    error,
    onRetry: () => void reload(),
    onClearFilters: () => { setSearch(''); setSearchText(''); setFilter('all'); },
    emptyActions: <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm tài xế</Button>,
  };

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Tên, số điện thoại, GPLX" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 280 }} />
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <Segmented<Filter> value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, ...(Object.keys(DRIVER_STATUS) as DriverStatus[]).map((k) => ({ value: k, label: DRIVER_STATUS[k].label }))]} />
      </div>
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void reload()} /></Tooltip>}
    </Flex>
  );

  const actionsFor = (d: Driver) => (
    <Space size={0}>
      <Button type="text" icon={<EditOutlined />} aria-label={`Sửa ${d.name}`} onClick={() => openForm(d)} />
      <Dropdown menu={{ items: [{ key: 'delete', label: 'Xoá', danger: true }], onClick: () => void remove(d) }}>
        <Button type="text" icon={<MoreOutlined />} aria-label={`Thao tác khác cho ${d.name}`} />
      </Dropdown>
    </Space>
  );

  const table = (
    <Table<Driver>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={status === 'ready' || status === 'refreshing' ? rows : []}
      scroll={{ x: true }}
      style={{ marginTop: 12 }}
      pagination={{ pageSize: 10, showTotal: (n) => `Tổng ${n} tài xế`, hideOnSinglePage: true }}
      columns={[
        { title: 'Họ và tên', dataIndex: 'name', fixed: 'left', render: (n: string, d) => <a onClick={() => openForm(d)}>{n}</a> },
        { title: 'Số điện thoại', dataIndex: 'phone' },
        { title: 'GPLX', dataIndex: 'licenseNo', responsive: ['lg'], render: (no: string, d) => `${d.licenseClass} · ${no}` },
        { title: 'Hạn GPLX', dataIndex: 'licenseExpiry', render: (date: string) => <LicenseExpiry date={date} /> },
        { title: 'Xe mặc định', dataIndex: 'vehicleId', render: (id?: string) => plateOf(id) ?? <Typography.Text type="secondary">—</Typography.Text> },
        { title: 'Trạng thái', dataIndex: 'status', render: (s: DriverStatus) => <Badge status={DRIVER_STATUS[s].badge} text={DRIVER_STATUS[s].label} /> },
        { title: '', key: 'op', fixed: 'right', width: 96, render: (_, d) => actionsFor(d) },
      ]}
    />
  );

  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((d) => (
            <Card key={d.id} size="small" hoverable onClick={() => openForm(d)}>
              <Flex justify="space-between" align="center">
                <Typography.Text strong>{d.name}</Typography.Text>
                <Badge status={DRIVER_STATUS[d.status].badge} text={DRIVER_STATUS[d.status].label} />
              </Flex>
              <Typography.Text type="secondary">{`${d.phone} · GPLX ${d.licenseClass} · ${plateOf(d.vehicleId) ?? 'chưa có xe'}`}</Typography.Text>
              <div><LicenseExpiry date={d.licenseExpiry} /></div>
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  return (
    <>
      <PageContainer
        title="Tài xế"
        subtitle={`${status === 'ready' ? rows.length : '…'} tài xế · ${tenant.name}`}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Danh mục' }, { title: 'Tài xế' }]}
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm tài xế</Button>}
        actionsMobile={<Button type="primary" icon={<PlusOutlined />} aria-label="Thêm tài xế" onClick={() => openForm('new')} />}
      >
        <Section flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
          {toolbar}
          {device.mobile ? cards : table}
        </Section>
      </PageContainer>
      <Drawer
        open={editing !== null}
        onClose={() => void requestClose()}
        title={editing === 'new' ? 'Thêm tài xế' : `Sửa tài xế ${editing?.name ?? ''}`}
        placement={device.mobile ? 'bottom' : 'right'}
        size={device.mobile ? '88%' : 480}
        destroyOnHidden
        footer={
          <Flex justify="end" gap={8}>
            {editing && editing !== 'new' && <Button danger style={{ marginRight: 'auto' }} onClick={() => void remove(editing)}>Xoá tài xế</Button>}
            <Button onClick={() => void requestClose()}>Huỷ</Button>
            <Button type="primary" loading={saving} onClick={() => void submit()}>Lưu</Button>
          </Flex>
        }
      >
        <Form<FormValues> form={form} layout="vertical" requiredMark="optional" onValuesChange={() => setDirty(true)}>
          <Form.Item name="name" label="Họ và tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ và tên' }]}>
            <Input placeholder="Nguyễn Văn A" />
          </Form.Item>
          <Form.Item name="phone" label="Số điện thoại" rules={[{ required: true, message: 'Nhập số điện thoại' }, { pattern: /^0\d{9}$/, message: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0' }]}>
            <Input inputMode="tel" placeholder="0912345678" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} sm={14}>
              <Form.Item name="licenseNo" label="Số GPLX" rules={[{ required: true, message: 'Nhập số GPLX' }, { pattern: /^\d{12}$/, message: 'Số GPLX gồm 12 chữ số' }]}>
                <Input inputMode="numeric" placeholder="12 chữ số" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="licenseClass" label="Hạng" rules={[{ required: true, message: 'Chọn hạng' }]}>
                <Select placeholder="Chọn" options={LICENSE_CLASSES.map((c) => ({ value: c, label: c }))} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="licenseExpiry" label="Hạn GPLX" rules={[{ required: true, message: 'Chọn ngày hết hạn' }]}>
            <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="vehicleId" label="Xe mặc định">
            <Select allowClear placeholder="Chọn xe" options={vehicles.rows.map((v) => ({ value: v.id, label: `${v.plate} · ${v.type}` }))} loading={vehicles.status === 'loading'} />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
            <Segmented<DriverStatus> options={(Object.keys(DRIVER_STATUS) as DriverStatus[]).map((k) => ({ value: k, label: DRIVER_STATUS[k].label }))} />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
