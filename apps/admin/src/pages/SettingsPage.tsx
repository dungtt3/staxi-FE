import { ExclamationCircleFilled } from '@ant-design/icons';
import { DataState, PageContainer, Section, tableStateProps, useConfirm, useDevice, useTenant, type DataStatus } from '@staxi/basis';
import { App, Button, Card, Col, Flex, Form, Input, InputNumber, Menu, Row, Select, Space, Switch, Table, theme, Typography, type FormRule } from 'antd';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import type { SettingsChange, SettingsGroup, TenantSettings } from '../mock/settings';
import { tenantDateTime } from '../mock/shipments';
import { ServiceError } from '../services/common';
import { DUE_DAYS, getSettings, groupLabel, listSettingsHistory, saveSettings, SETTINGS_FIELDS, SETTINGS_GROUPS, settingsErrors, SPEED_LIMIT } from '../services/settings';

type Values = Record<string, unknown>;

/** Form values equal the saved ones (empty text and a missing value count as equal). */
function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (v === '' || v === null ? undefined : v);
  return Object.is(norm(a), norm(b));
}

/** Text fields are saved trimmed, so the form shows what was stored. */
const trimmed = (values: Values): Values => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

/** The inputs of one settings group. */
function GroupFields({ group, rule }: { group: SettingsGroup; rule: (field: string) => FormRule[] }) {
  const label = (field: string) => SETTINGS_FIELDS[group][field].label;
  const item = (field: string, input: ReactNode, o: { required?: boolean; extra?: ReactNode; switch?: boolean; upper?: boolean } = {}) => (
    <Form.Item
      key={field}
      name={field}
      label={label(field)}
      rules={rule(field)}
      required={o.required}
      extra={o.extra}
      valuePropName={o.switch ? 'checked' : undefined}
      normalize={o.upper ? (v?: string) => v?.toUpperCase() : undefined}
    >
      {input}
    </Form.Item>
  );
  switch (group) {
    case 'branch':
      return (
        <>
          {item('name', <Input maxLength={120} />, { required: true })}
          {item('address', <Input.TextArea rows={2} maxLength={250} />, { required: true })}
          <Row gutter={16}>
            <Col xs={24} md={12}>{item('phone', <Input inputMode="tel" maxLength={11} />)}</Col>
            <Col xs={24} md={12}>{item('email', <Input type="email" inputMode="email" maxLength={120} />, { required: true })}</Col>
          </Row>
        </>
      );
    case 'operations':
      return (
        <>
          {item('speedLimitKmh', <InputNumber suffix="km/h" precision={0} style={{ width: 200 }} />, { required: true, extra: `Từ ${SPEED_LIMIT.min} đến ${SPEED_LIMIT.max} km/h; vượt ngưỡng sẽ báo trên màn Theo dõi xe.` })}
          {item('autoAssign', <Switch />, { switch: true, extra: 'Chuyến mới được gán xe rảnh gần nhất.' })}
          {item('requireProofPhoto', <Switch />, { switch: true, extra: 'Tài xế phải chụp ảnh khi giao hàng.' })}
        </>
      );
    case 'accounting':
      return (
        <>
          <Row gutter={16}>
            <Col xs={24} md={12}>{item('vatRate', <InputNumber suffix="%" style={{ width: '100%' }} />, { required: true, extra: '0, 5, 8 hoặc 10%.' })}</Col>
            <Col xs={24} md={12}>{item('dueDays', <InputNumber suffix="ngày" precision={0} style={{ width: '100%' }} />, { required: true, extra: `Từ ${DUE_DAYS.min} đến ${DUE_DAYS.max} ngày kể từ ngày lập hoá đơn.` })}</Col>
          </Row>
          {item('invoiceSeries', <Input maxLength={7} style={{ width: 200 }} />, { required: true, upper: true, extra: 'Ví dụ 1C26TAA.' })}
        </>
      );
    case 'notifications':
      return (
        <>
          {item('email', <Input type="email" inputMode="email" maxLength={120} />, { required: true })}
          {item('notifyIncident', <Switch />, { switch: true })}
          {item('notifyOverdue', <Switch />, { switch: true })}
          {item('dailyDigest', <Switch />, { switch: true, extra: 'Gửi lúc 7:00 mỗi sáng.' })}
        </>
      );
  }
}

/** SettingsPage: group menu (a Select on mobile), one form per group, sticky unsaved-changes bar, leave guards and change history. */
export function SettingsPage() {
  const device = useDevice();
  const { tenant, setDirty } = useTenant();
  const { message } = App.useApp();
  const { confirmLeave } = useConfirm();
  const { token } = theme.useToken();
  const [form] = Form.useForm<Values>();
  const [group, setGroup] = useState<SettingsGroup>('branch');
  const [settings, setSettings] = useState<TenantSettings>();
  const [history, setHistory] = useState<SettingsChange[]>([]);
  const [status, setStatus] = useState<DataStatus>('loading');
  const [error, setError] = useState<{ code?: number; requestId?: string; at?: Date }>();
  /** Bumped to remount the form with the saved values (discard, save, reload, group switch). */
  const [formKey, setFormKey] = useState(0);
  /** Values after the user's last edit; `undefined` until the user edits the freshly reset form. */
  const [edited, setEdited] = useState<Values>();
  /** Remounts the form with the saved values and forgets the edits in the same update, so `dirty` never flips on a reset. */
  const resetForm = useCallback(() => {
    setFormKey((k) => k + 1);
    setEdited(undefined);
  }, []);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async (fresh = false) => {
    const n = ++seq.current;
    setStatus((s) => (!fresh && s === 'ready' ? 'refreshing' : 'loading'));
    try {
      const [s, h] = await Promise.all([getSettings(tenant.id), listSettingsHistory(tenant.id)]);
      if (n !== seq.current) return;
      setSettings(s);
      setHistory(h);
      resetForm();
      setStatus('ready');
    } catch (e) {
      if (n !== seq.current) return;
      const err = e instanceof ServiceError ? e : undefined;
      setError({ code: err?.code, requestId: err?.requestId, at: new Date() });
      setStatus('error');
    }
  }, [tenant.id, resetForm]);
  useEffect(() => { void load(true); }, [load]);

  const ready = status === 'ready' || status === 'refreshing';
  const saved = ready ? (settings?.[group] as unknown as Values | undefined) : undefined;
  const dirty = !!saved && !!edited && Object.keys(SETTINGS_FIELDS[group]).some((k) => k in edited && !sameValue(edited[k], saved[k]));

  // The tenant switcher asks before dropping unsaved edits (and offers to save); leaving the page clears the flag.
  const saveRef = useRef<() => Promise<boolean>>(() => Promise.resolve(false));
  const onSave = useCallback(() => saveRef.current(), []);
  useEffect(() => { setDirty(dirty, { onSave }); }, [dirty, setDirty, onSave]);
  useEffect(() => () => setDirty(false), [setDirty]);
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  // The form instance keeps its values across remounts, so reset it to the saved values explicitly.
  useEffect(() => { form.resetFields(); }, [form, formKey]);
  const discard = resetForm;

  /** Validates and saves the current group; `true` when saved (the bar disappears, history gains the entries). */
  const save = async (): Promise<boolean> => {
    let values: Values;
    try {
      values = await form.validateFields();
    } catch {
      return false; // errors are shown on the fields
    }
    setSaving(true);
    try {
      const changes = await saveSettings(tenant.id, group, trimmed(values) as never);
      setSettings((s) => s && { ...s, [group]: { ...s[group], ...trimmed(values) } });
      setHistory((h) => [...changes, ...h]);
      resetForm();
      message.success(changes.length ? `Đã lưu ${changes.length} thay đổi trong "${groupLabel(group)}"` : 'Không có thay đổi để lưu');
      return true;
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được cấu hình');
      return false;
    } finally {
      setSaving(false);
    }
  };

  saveRef.current = save;

  /** Asks Ở lại / Bỏ thay đổi / Lưu when there are unsaved edits; `true` when the caller may go on. */
  const settle = async (): Promise<boolean> => {
    if (!dirty) return true;
    const choice = await confirmLeave({ text: `Các thay đổi trong "${groupLabel(group)}" chưa được lưu.` });
    if (choice === 'stay') return false;
    if (choice === 'save') return save();
    return true;
  };

  const changeGroup = async (next: SettingsGroup) => {
    if (next === group) return;
    if (!(await settle())) return;
    setGroup(next);
    resetForm();
  };

  // Leaving the route while dirty: confirm, then proceed or stay.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  const settleRef = useRef(settle);
  settleRef.current = settle;
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let active = true;
    void settleRef.current().then((go) => {
      if (!active) return;
      if (go) blocker.proceed();
      else blocker.reset();
    });
    return () => { active = false; };
  }, [blocker.state]); // once per blocked navigation

  /** Antd rule running the shared validation for one field. */
  const rule = (field: string): FormRule[] => [
    {
      validator: (_, value) => {
        const err = settingsErrors(group, { ...form.getFieldsValue(), [field]: value })[field];
        return err ? Promise.reject(new Error(err)) : Promise.resolve();
      },
    },
  ];

  const groupInfo = SETTINGS_GROUPS.find((g) => g.key === group)!;
  const menu = (
    <Section flush title="Nhóm cấu hình">
      <Menu
        mode="inline"
        selectedKeys={[group]}
        items={SETTINGS_GROUPS.map((g) => ({ key: g.key, label: g.label }))}
        onClick={(e) => void changeGroup(e.key as SettingsGroup)}
        style={{ borderInlineEnd: 0, background: 'transparent' }}
        aria-label="Nhóm cấu hình"
      />
    </Section>
  );
  const groupSelect = (
    <Section title="Nhóm cấu hình">
      <Select
        value={group}
        onChange={(g) => void changeGroup(g)}
        options={SETTINGS_GROUPS.map((g) => ({ value: g.key, label: g.label }))}
        aria-label="Nhóm cấu hình"
        style={{ width: '100%' }}
      />
    </Section>
  );

  const formSection = (
    <Section title={groupInfo.label}>
      <Typography.Paragraph type="secondary">{groupInfo.description}</Typography.Paragraph>
      <DataState status={status} objectName="cấu hình" error={error} onRetry={() => void load()}>
        {saved && (
          <Form key={`${tenant.id}-${group}-${formKey}`} form={form} layout="vertical" initialValues={saved} requiredMark="optional" disabled={saving} style={{ maxWidth: 640 }} onValuesChange={(_, all: Values) => setEdited(all)} onFinish={() => void save()}>
            <GroupFields group={group} rule={rule} />
          </Form>
        )}
      </DataState>
    </Section>
  );

  const change = (h: SettingsChange) => (
    <span style={{ overflowWrap: 'anywhere' }}>
      <Typography.Text delete type="secondary">{h.from}</Typography.Text>
      {' → '}
      <Typography.Text strong>{h.to}</Typography.Text>
    </span>
  );
  const historyStatus: DataStatus = ready && !history.length ? 'empty' : status;
  const historyState = { status: historyStatus, objectName: 'thay đổi', error, onRetry: () => void load() };
  const historyTable = (
    <Table<SettingsChange>
      {...tableStateProps(historyState)}
      size="small"
      rowKey="id"
      dataSource={ready ? history : []}
      pagination={history.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
      scroll={{ x: 760 }}
      columns={[
        { title: 'Thời gian', dataIndex: 'at', width: 140, render: (at: string) => <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{tenantDateTime(at)}</span> },
        { title: 'Người thực hiện', dataIndex: 'actor', width: 170 },
        { title: 'Nhóm', dataIndex: 'group', width: 160, render: (g: SettingsGroup) => groupLabel(g) },
        { title: 'Trường', dataIndex: 'label', width: 200 },
        { title: 'Thay đổi', key: 'change', render: (_: unknown, h) => change(h) },
      ]}
    />
  );
  const historyCards = (
    <DataState {...historyState}>
      <Flex vertical gap={8}>
        {history.map((h) => (
          <Card key={h.id} size="small" aria-label={`${h.label} ${tenantDateTime(h.at)}`}>
            <Typography.Text strong>{h.label}</Typography.Text>
            <div>{change(h)}</div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{`${groupLabel(h.group)} · ${h.actor} · ${tenantDateTime(h.at)}`}</Typography.Text>
          </Card>
        ))}
      </Flex>
    </DataState>
  );

  const footer = dirty && (
    <Flex align="center" justify="space-between" gap={12} wrap role="region" aria-label="Thay đổi chưa lưu">
      <Space size={8}>
        <ExclamationCircleFilled style={{ color: token.colorWarning }} />
        <Typography.Text strong>Có thay đổi chưa lưu</Typography.Text>
      </Space>
      <Space>
        <Button onClick={discard} disabled={saving}>Huỷ thay đổi</Button>
        <Button type="primary" loading={saving} onClick={() => void save()}>Lưu</Button>
      </Space>
    </Flex>
  );

  return (
    <PageContainer
      title="Cấu hình"
      subtitle={tenant.name}
      breadcrumb={[{ title: 'Trang chủ' }, { title: 'Cấu hình' }]}
      footer={footer || undefined}
    >
      {device.mobile ? (
        <>
          {groupSelect}
          {formSection}
        </>
      ) : (
        <Row gutter={24} wrap={false}>
          <Col flex={device.tablet ? '200px' : '240px'}>{menu}</Col>
          <Col flex="auto" style={{ minWidth: 0 }}>{formSection}</Col>
        </Row>
      )}
      <Section title="Lịch sử thay đổi" flush={!device.mobile} plain={device.mobile} style={device.mobile ? { background: 'transparent' } : undefined}>
        {device.mobile ? historyCards : historyTable}
      </Section>
    </PageContainer>
  );
}
