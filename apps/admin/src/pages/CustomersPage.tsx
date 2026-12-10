import { EditOutlined, MoreOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { ASSET_STATUS, DataState, PageContainer, Section, tableStateProps, useConfirm, useDevice, useTenant } from '@staxi/basis';
import { App, Badge, Button, Card, Col, Drawer, Dropdown, Flex, Form, Input, Row, Segmented, Space, Switch, Table, Tooltip, Typography } from 'antd';
import { useState } from 'react';
import { useListData } from '../hooks/useListData';
import type { Customer } from '../mock/customers';
import { deleteCustomer, listCustomers, saveCustomer } from '../services/customers';

type Filter = 'active' | 'inactive' | 'all';
interface FormValues { name: string; taxCode: string; contact: string; phone: string; email?: string; address: string; active: boolean }

const statusOf = (c: Customer) => ASSET_STATUS[c.active ? 'active' : 'inactive'];

/** CatalogPage: customers (shippers) of the current tenant. */
export function CustomersPage() {
  const device = useDevice();
  const { tenant, dirty, setDirty } = useTenant();
  const { message } = App.useApp();
  const { confirmDelete, confirmLeave } = useConfirm();
  const [search, setSearch] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<FormValues>();

  const { rows, status, error, reload } = useListData(
    () => listCustomers({ tenantId: tenant.id, search, status: filter }),
    [tenant.id, search, filter],
    !!search || filter !== 'all',
  );

  const openForm = (c: Customer | 'new') => {
    setEditing(c);
    form.setFieldsValue(
      c === 'new'
        ? { name: '', taxCode: '', contact: '', phone: '', email: undefined, address: '', active: true }
        : { name: c.name, taxCode: c.taxCode, contact: c.contact, phone: c.phone, email: c.email, address: c.address, active: c.active },
    );
  };
  const closeForm = () => { setEditing(null); setDirty(false); form.resetFields(); };
  const requestClose = async () => {
    if (!dirty) return closeForm();
    const choice = await confirmLeave({ text: 'Bạn đã sửa thông tin khách hàng nhưng chưa lưu.' });
    if (choice === 'discard') closeForm();
    if (choice === 'save') void submit();
  };

  const submit = async () => {
    let values: FormValues;
    try { values = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const prev = editing && editing !== 'new' ? editing : undefined;
      await saveCustomer({
        id: prev?.id,
        tenantId: tenant.id,
        name: values.name.trim(),
        taxCode: values.taxCode.trim(),
        contact: values.contact.trim(),
        phone: values.phone.replace(/\s/g, ''),
        email: values.email?.trim() || undefined,
        address: values.address.trim(),
        active: values.active,
      });
      message.success(prev ? `Đã lưu khách hàng ${values.name}` : `Đã thêm khách hàng ${values.name}`);
      closeForm();
      void reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được khách hàng');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Customer) => {
    if (!(await confirmDelete({ object: `khách hàng ${c.name}`, text: 'Khách hàng sẽ bị xoá khỏi danh mục của chi nhánh này. Các chuyến đã tạo vẫn được giữ.', okText: 'Xoá khách hàng' }))) return;
    try {
      await deleteCustomer(c.id);
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không xoá được khách hàng ${c.name}`);
      return;
    }
    message.success(`Đã xoá khách hàng ${c.name}`);
    if (editing && editing !== 'new' && editing.id === c.id) closeForm();
    void reload();
  };

  const stateOptions = {
    status,
    objectName: 'khách hàng',
    query: search || undefined,
    error,
    onRetry: () => void reload(),
    onClearFilters: () => { setSearch(''); setSearchText(''); setFilter('all'); },
    emptyActions: <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm khách hàng</Button>,
  };

  const toolbar = (
    <Flex gap={8} wrap align="center" style={{ padding: device.mobile ? 0 : '16px 16px 0' }}>
      <Input.Search placeholder="Tên, mã số thuế, liên hệ" allowClear value={searchText} onChange={(e) => setSearchText(e.target.value)} onSearch={setSearch} style={{ width: device.mobile ? '100%' : 280 }} />
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <Segmented<Filter> value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'active', label: ASSET_STATUS.active.label }, { value: 'inactive', label: ASSET_STATUS.inactive.label }]} />
      </div>
      {!device.mobile && <div style={{ flex: 1 }} />}
      {!device.mobile && <Tooltip title="Làm mới"><Button icon={<ReloadOutlined />} aria-label="Làm mới" onClick={() => void reload()} /></Tooltip>}
    </Flex>
  );

  const actionsFor = (c: Customer) => (
    <Space size={0}>
      <Button type="text" icon={<EditOutlined />} aria-label={`Sửa ${c.name}`} onClick={() => openForm(c)} />
      <Dropdown menu={{ items: [{ key: 'delete', label: 'Xoá', danger: true }], onClick: () => void remove(c) }}>
        <Button type="text" icon={<MoreOutlined />} aria-label={`Thao tác khác cho ${c.name}`} />
      </Dropdown>
    </Space>
  );

  const table = (
    <Table<Customer>
      {...tableStateProps(stateOptions)}
      size="middle"
      rowKey="id"
      dataSource={status === 'ready' || status === 'refreshing' ? rows : []}
      scroll={{ x: true }}
      style={{ marginTop: 12 }}
      pagination={{ pageSize: 10, showTotal: (n) => `Tổng ${n} khách hàng`, hideOnSinglePage: true }}
      columns={[
        { title: 'Khách hàng', dataIndex: 'name', fixed: 'left', render: (n: string, c) => <a onClick={() => openForm(c)}>{n}</a> },
        { title: 'Mã số thuế', dataIndex: 'taxCode' },
        { title: 'Liên hệ', dataIndex: 'contact', render: (n: string, c) => `${n} · ${c.phone}` },
        { title: 'Địa chỉ', dataIndex: 'address', responsive: ['lg'], ellipsis: true },
        { title: 'Trạng thái', key: 'status', render: (_, c) => <Badge status={statusOf(c).badge} text={statusOf(c).label} /> },
        { title: '', key: 'op', fixed: 'right', width: 96, render: (_, c) => actionsFor(c) },
      ]}
    />
  );

  const cards = (
    <div style={{ marginTop: 12 }}>
      <DataState {...stateOptions}>
        <Flex vertical gap={8}>
          {rows.map((c) => (
            <Card key={c.id} size="small" hoverable onClick={() => openForm(c)}>
              <Flex justify="space-between" align="start" gap={8}>
                <Typography.Text strong>{c.name}</Typography.Text>
                <Badge status={statusOf(c).badge} text={statusOf(c).label} style={{ flex: 'none' }} />
              </Flex>
              <Typography.Text type="secondary">{`MST ${c.taxCode} · ${c.contact} · ${c.phone}`}</Typography.Text>
            </Card>
          ))}
        </Flex>
      </DataState>
    </div>
  );

  return (
    <>
      <PageContainer
        title="Khách hàng"
        subtitle={`${status === 'ready' ? rows.length : '…'} khách hàng · ${tenant.name}`}
        breadcrumb={[{ title: 'Trang chủ' }, { title: 'Danh mục' }, { title: 'Khách hàng' }]}
        actions={<Button type="primary" icon={<PlusOutlined />} onClick={() => openForm('new')}>Thêm khách hàng</Button>}
        actionsMobile={<Button type="primary" icon={<PlusOutlined />} aria-label="Thêm khách hàng" onClick={() => openForm('new')} />}
      >
        <Section flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
          {toolbar}
          {device.mobile ? cards : table}
        </Section>
      </PageContainer>
      <Drawer
        open={editing !== null}
        onClose={() => void requestClose()}
        title={editing === 'new' ? 'Thêm khách hàng' : `Sửa khách hàng ${editing?.name ?? ''}`}
        placement={device.mobile ? 'bottom' : 'right'}
        size={device.mobile ? '88%' : 520}
        destroyOnHidden
        footer={
          <Flex justify="end" gap={8}>
            {editing && editing !== 'new' && <Button danger style={{ marginRight: 'auto' }} onClick={() => void remove(editing)}>Xoá khách hàng</Button>}
            <Button onClick={() => void requestClose()}>Huỷ</Button>
            <Button type="primary" loading={saving} onClick={() => void submit()}>Lưu</Button>
          </Flex>
        }
      >
        <Form<FormValues> form={form} layout="vertical" requiredMark="optional" onValuesChange={() => setDirty(true)}>
          <Form.Item name="name" label="Tên khách hàng" rules={[{ required: true, whitespace: true, message: 'Nhập tên khách hàng' }]}>
            <Input placeholder="Công ty CP …" />
          </Form.Item>
          <Form.Item name="taxCode" label="Mã số thuế" extra="10 chữ số, chi nhánh thêm -001" rules={[{ required: true, message: 'Nhập mã số thuế' }, { pattern: /^\d{10}(-\d{3})?$/, message: 'Mã số thuế chưa đúng định dạng' }]}>
            <Input inputMode="numeric" placeholder="0101234567" />
          </Form.Item>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="contact" label="Người liên hệ" rules={[{ required: true, whitespace: true, message: 'Nhập người liên hệ' }]}>
                <Input placeholder="Họ và tên" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="phone" label="Số điện thoại" rules={[{ required: true, message: 'Nhập số điện thoại' }, { pattern: /^0\d{9}$/, message: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0' }]}>
                <Input inputMode="tel" placeholder="0912345678" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Email chưa đúng định dạng' }]}>
            <Input inputMode="email" placeholder="ten@congty.vn" />
          </Form.Item>
          <Form.Item name="address" label="Địa chỉ" rules={[{ required: true, whitespace: true, message: 'Nhập địa chỉ' }]}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="active" label="Đang giao dịch" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
