import { CarOutlined, CloseCircleOutlined, MoreOutlined } from '@ant-design/icons';
import { DataState, formatDateTime, formatWeight, PageContainer, ReasonConfirmModal, Section, SHIPMENT_STATUS, useDevice, useTenant, type DataStatus } from '@staxi/basis';
import { App, Button, Col, Descriptions, Dropdown, Empty, Flex, Modal, Result, Row, Select, Skeleton, Timeline, Typography } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { StatusTag } from '../components/StatusTag';
import type { Shipment } from '../mock/shipments';
import type { Vehicle } from '../mock/vehicles';
import { ServiceError } from '../services/common';
import { activeVehicles } from '../services/vehicles';
import { assignVehicle, CANCELLABLE, cancelShipment, getShipment } from '../services/shipments';

type Tab = 'overview' | 'journey';
type LoadStatus = DataStatus | 'notFound';

const CANCEL_REASONS = [
  { value: 'Khách huỷ đơn', label: 'Khách huỷ đơn' },
  { value: 'Không có xe phù hợp', label: 'Không có xe phù hợp' },
  { value: 'Sai thông tin chuyến', label: 'Sai thông tin chuyến' },
  { value: 'other', label: 'Khác' },
];

/** DetailPage: one shipment of the current tenant; another tenant's or an unknown id shows "not found". */
export function ShipmentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const device = useDevice();
  const { tenant } = useTenant();
  const { message } = App.useApp();
  const [shipment, setShipment] = useState<Shipment>();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  const [tab, setTab] = useState<Tab>('overview');
  const [assignOpen, setAssignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const seq = useRef(0);

  /** `fresh` (tenant or id changed) shows `loading`, so another tenant's shipment and its actions are never shown. */
  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    setStatus((s) => (!fresh && s === 'ready' ? 'refreshing' : 'loading'));
    try {
      const s = await getShipment(tenant.id, id);
      if (n !== seq.current) return;
      setShipment(s);
      setStatus(s ? 'ready' : 'notFound');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id, id]);
  useEffect(() => { void load(true); }, [load]);

  const toList = () => navigate('/shipments');
  const breadcrumb = (code: string) => [{ title: 'Trang chủ' }, { title: 'Chuyến hàng', href: '/shipments', onClick: (e: MouseEvent) => { e.preventDefault(); toList(); } }, { title: code }];

  if (status === 'notFound') {
    return (
      <PageContainer breadcrumb={breadcrumb('Không tìm thấy')}>
        <Section plain>
          <Result
            status="404"
            title="Không tìm thấy chuyến hàng"
            subTitle={`Chuyến không tồn tại hoặc không thuộc ${tenant.name}.`}
            extra={<Button type="primary" onClick={toList}>Về danh sách chuyến</Button>}
          />
        </Section>
      </PageContainer>
    );
  }

  if (!shipment || status === 'loading' || status === 'error') {
    return (
      <PageContainer title={status === 'error' ? 'Chuyến hàng' : <Skeleton.Input active size="small" />} breadcrumb={breadcrumb('…')} onBack={toList}>
        <Section>
          <DataState status={status === 'error' ? 'error' : 'loading'} objectName="chuyến hàng" error={error} onRetry={() => void load()}>
            {null}
          </DataState>
        </Section>
      </PageContainer>
    );
  }

  const s = shipment;
  const canAssign = s.status === 'pending';
  const canCancel = CANCELLABLE.includes(s.status);

  const doCancel = async ({ reason, note }: { reason: string; note?: string }) => {
    try {
      await cancelShipment(s.id, reason === 'other' ? 'Khác' : reason, note?.trim() || undefined);
      message.success(`Đã huỷ chuyến ${s.code}`);
      setCancelOpen(false);
      void load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : `Không huỷ được chuyến ${s.code}`);
    }
  };

  const mobileMenu = [
    ...(canAssign ? [{ key: 'assign', icon: <CarOutlined />, label: 'Gán xe' }] : []),
    ...(canCancel ? [{ key: 'cancel', icon: <CloseCircleOutlined />, label: 'Huỷ chuyến', danger: true }] : []),
  ];

  const info = (
    <Section title="Thông tin chuyến">
      <Descriptions
        column={{ xs: 1, sm: 2 }}
        size="small"
        items={[
          { key: 'customer', label: 'Khách hàng', children: s.customerName, span: { xs: 1, sm: 2 } },
          { key: 'cargo', label: 'Hàng hoá', children: s.cargo },
          { key: 'weight', label: 'Khối lượng', children: formatWeight(s.weightKg) },
          { key: 'pickup', label: 'Điểm lấy hàng', children: s.pickup, span: { xs: 1, sm: 2 } },
          { key: 'dropoff', label: 'Điểm giao hàng', children: s.dropoff, span: { xs: 1, sm: 2 } },
          { key: 'planned', label: 'Lấy hàng dự kiến', children: formatDateTime(s.plannedAt) },
          { key: 'due', label: 'Hạn giao', children: formatDateTime(s.dueAt) },
          ...(s.deliveredAt ? [{ key: 'delivered', label: 'Đã giao lúc', children: formatDateTime(s.deliveredAt) }] : []),
          ...(s.note ? [{ key: 'note', label: s.status === 'cancelled' ? 'Lý do huỷ' : 'Ghi chú', children: s.note, span: { xs: 1, sm: 2 } }] : []),
          { key: 'created', label: 'Tạo lúc', children: formatDateTime(s.createdAt) },
        ]}
      />
    </Section>
  );

  const journey = (
    <Section title="Hành trình">
      <Timeline
        items={[...s.events]
          .sort((a, b) => dayjs(a.at).valueOf() - dayjs(b.at).valueOf())
          .map((e) => ({
            key: e.id,
            color: SHIPMENT_STATUS[e.status].color,
            title: formatDateTime(e.at),
            content: (
              <>
                <Typography.Text strong>{e.title}</Typography.Text>
                {e.description && <div><Typography.Text type="secondary">{e.description}</Typography.Text></div>}
              </>
            ),
          }))}
      />
    </Section>
  );

  const side = (
    <Section title="Xe & tài xế" extra={canAssign && !device.mobile ? <Button size="small" onClick={() => setAssignOpen(true)}>Gán xe</Button> : undefined}>
      {s.plate ? (
        <Descriptions
          column={1}
          size="small"
          items={[
            { key: 'plate', label: 'Biển số', children: <Typography.Text strong>{s.plate}</Typography.Text> },
            { key: 'driver', label: 'Tài xế', children: s.driverName ?? '—' },
            { key: 'status', label: 'Trạng thái', children: <StatusTag def={SHIPMENT_STATUS[s.status]} /> },
          ]}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={s.status === 'cancelled' ? 'Chuyến đã huỷ' : 'Chưa gán xe'} />
      )}
    </Section>
  );

  return (
    <>
      <PageContainer
        title={s.code}
        status={<StatusTag def={SHIPMENT_STATUS[s.status]} />}
        subtitle={`${s.customerName} · ${tenant.name}`}
        breadcrumb={breadcrumb(s.code)}
        onBack={toList}
        tabs={[{ key: 'overview', label: 'Tổng quan' }, { key: 'journey', label: 'Hành trình' }]}
        activeTab={tab}
        onTabChange={(k) => setTab(k as Tab)}
        actions={
          <>
            {canCancel && <Button danger onClick={() => setCancelOpen(true)}>Huỷ chuyến</Button>}
            {canAssign && <Button type="primary" icon={<CarOutlined />} onClick={() => setAssignOpen(true)}>Gán xe</Button>}
          </>
        }
        actionsMobile={
          mobileMenu.length ? (
            <Dropdown menu={{ items: mobileMenu, onClick: ({ key }) => (key === 'assign' ? setAssignOpen(true) : setCancelOpen(true)) }} trigger={['click']}>
              <Button icon={<MoreOutlined />} aria-label="Thao tác chuyến" />
            </Dropdown>
          ) : null
        }
      >
        <Row gutter={[device.mobile ? 16 : 24, device.mobile ? 16 : 24]}>
          <Col xs={24} xl={16}>{tab === 'overview' ? info : journey}</Col>
          <Col xs={24} xl={8}>{side}</Col>
        </Row>
      </PageContainer>
      <AssignVehicleModal
        open={assignOpen}
        shipment={s}
        tenantId={tenant.id}
        onClose={() => setAssignOpen(false)}
        onAssigned={(next) => {
          message.success(`Đã gán xe ${next.plate} cho chuyến ${next.code}`);
          setAssignOpen(false);
          void load();
        }}
      />
      <ReasonConfirmModal
        open={cancelOpen}
        title={`Huỷ chuyến ${s.code}?`}
        description="Khách hàng và tài xế sẽ được báo chuyến đã huỷ. Thao tác này không hoàn tác được."
        reasons={CANCEL_REASONS}
        noteRequiredFor="other"
        okText="Huỷ chuyến"
        cancelText="Không huỷ"
        onConfirm={doCancel}
        onCancel={() => setCancelOpen(false)}
      />
    </>
  );
}

interface AssignVehicleModalProps {
  open: boolean;
  shipment: Shipment;
  tenantId: string;
  onClose: () => void;
  onAssigned: (s: Shipment) => void;
}

/** Picks an active vehicle of the tenant for a pending shipment. */
function AssignVehicleModal({ open, shipment, tenantId, onClose, onAssigned }: AssignVehicleModalProps) {
  const { message } = App.useApp();
  const [vehicles, setVehicles] = useState<Vehicle[]>();
  const [vehicleId, setVehicleId] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setVehicles(undefined);
    setVehicleId(undefined);
    activeVehicles(tenantId).then((v) => alive && setVehicles(v));
    return () => { alive = false; };
  }, [open, tenantId]);

  const submit = async () => {
    if (!vehicleId) return;
    setBusy(true);
    try {
      onAssigned(await assignVehicle(shipment.id, vehicleId));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không gán được xe');
    } finally {
      setBusy(false);
    }
  };

  const tooSmall = (v: Vehicle) => v.capacityKg < shipment.weightKg;
  return (
    <Modal open={open} title={`Gán xe cho chuyến ${shipment.code}`} okText="Gán xe" cancelText="Huỷ" okButtonProps={{ disabled: !vehicleId, loading: busy }} onOk={() => void submit()} onCancel={onClose} destroyOnHidden>
      <Typography.Paragraph type="secondary">{`${shipment.cargo} · ${formatWeight(shipment.weightKg)}`}</Typography.Paragraph>
      <Flex vertical gap={4}>
        <label htmlFor="assign-vehicle">Xe đang hoạt động</label>
        <Select
          id="assign-vehicle"
          value={vehicleId}
          onChange={setVehicleId}
          placeholder="Chọn xe"
          loading={!vehicles}
          showSearch={{ optionFilterProp: 'label' }}
          notFoundContent={vehicles ? 'Chi nhánh chưa có xe đang hoạt động. Thêm hoặc kích hoạt xe ở Danh mục › Xe.' : 'Đang tải…'}
          options={(vehicles ?? []).map((v) => ({
            value: v.id,
            label: `${v.plate} · ${v.type}${v.driver ? ` · ${v.driver}` : ''}${tooSmall(v) ? ' (quá tải)' : ''}`,
            disabled: tooSmall(v),
          }))}
        />
        {vehicles && vehicles.length === 0 && <Typography.Text type="secondary">Chi nhánh chưa có xe đang hoạt động.</Typography.Text>}
      </Flex>
    </Modal>
  );
}
