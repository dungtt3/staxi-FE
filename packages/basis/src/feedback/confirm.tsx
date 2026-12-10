import { ExclamationCircleFilled, WarningFilled } from '@ant-design/icons';
import { Alert, App, Button, Form, Input, Modal, Select, Typography } from 'antd';
import { useCallback, useState, type ReactNode } from 'react';

export type LeaveChoice = 'stay' | 'discard' | 'save';

/**
 * Standard confirmations built on `App.useApp().modal` (titles are questions naming the object,
 * buttons repeat the verb, the destructive button is `danger`, the safe one keeps focus).
 */
export function useConfirm() {
  const { modal } = App.useApp();

  /** Level 1: recoverable delete. Resolves `true` when confirmed. */
  const confirmDelete = useCallback(
    (o: { object: string; text?: ReactNode; okText?: string }) =>
      new Promise<boolean>((resolve) => {
        modal.confirm({
          title: `Xoá ${o.object}?`,
          icon: <ExclamationCircleFilled style={{ color: '#faad14' }} />,
          content: o.text,
          okText: o.okText ?? 'Xoá',
          okButtonProps: { danger: true },
          cancelText: 'Huỷ',
          autoFocusButton: 'cancel',
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      }),
    [modal],
  );

  /** Level 5: leaving with unsaved changes → `stay` | `discard` | `save`. */
  const confirmLeave = useCallback(
    (o: { text?: ReactNode } = {}) =>
      new Promise<LeaveChoice>((resolve) => {
        const instance = modal.confirm({
          title: 'Lưu thay đổi trước khi rời trang?',
          content: o.text ?? 'Các thay đổi chưa lưu sẽ bị mất.',
          footer: () => (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <Button type="text" autoFocus onClick={() => { instance.destroy(); resolve('stay'); }}>Ở lại</Button>
              <Button danger onClick={() => { instance.destroy(); resolve('discard'); }}>Bỏ thay đổi</Button>
              <Button type="primary" onClick={() => { instance.destroy(); resolve('save'); }}>Lưu và rời đi</Button>
            </div>
          ),
        });
      }),
    [modal],
  );

  return { confirmDelete, confirmLeave };
}

export interface TypedConfirmModalProps {
  open: boolean;
  title: string;
  description: ReactNode;
  /** What will be affected, e.g. "128 xe · 2.341 chuyến sẽ bị xoá". */
  impact?: ReactNode;
  /** The code the user must type to enable the action. */
  code: string;
  okText: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/** Level 3: irreversible or bulk action; the danger button stays disabled until the code is typed exactly. */
export function TypedConfirmModal({ open, title, description, impact, code, okText, onConfirm, onCancel }: TypedConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => { setTyped(''); onCancel(); };
  return (
    <Modal
      open={open}
      title={<span><WarningFilled style={{ color: '#ff4d4f', marginRight: 8 }} />{title}</span>}
      onCancel={close}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={close}>Huỷ</Button>,
        <Button key="ok" type="primary" danger disabled={typed !== code} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(); setTyped(''); } finally { setBusy(false); } }}>
          {okText}
        </Button>,
      ]}
    >
      <Typography.Paragraph type="secondary">{description}</Typography.Paragraph>
      {impact && <Alert type="error" showIcon title={impact} style={{ marginBottom: 12 }} />}
      <div style={{ marginBottom: 6 }}>Gõ <Typography.Text code>{code}</Typography.Text> để xác nhận</div>
      <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={code} aria-label={`Gõ ${code} để xác nhận`} autoComplete="off" />
    </Modal>
  );
}

export interface ReasonConfirmModalProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  reasons: { value: string; label: string }[];
  /** Reason value that makes the note required (e.g. "other"). */
  noteRequiredFor?: string;
  okText: string;
  cancelText: string;
  onConfirm: (result: { reason: string; note?: string }) => void | Promise<void>;
  onCancel: () => void;
}

/** Level 2: action that affects others; a reason is required. */
export function ReasonConfirmModal({ open, title, description, reasons, noteRequiredFor, okText, cancelText, onConfirm, onCancel }: ReasonConfirmModalProps) {
  const [form] = Form.useForm<{ reason: string; note?: string }>();
  const reason = Form.useWatch('reason', form);
  return (
    <Modal
      open={open}
      title={title}
      okText={okText}
      cancelText={cancelText}
      okButtonProps={{ danger: true }}
      destroyOnHidden
      onCancel={() => { form.resetFields(); onCancel(); }}
      onOk={async () => {
        let values: { reason: string; note?: string };
        try { values = await form.validateFields(); } catch { return; } // errors are shown on the fields
        await onConfirm(values);
        form.resetFields();
      }}
    >
      {description && <Typography.Paragraph type="secondary">{description}</Typography.Paragraph>}
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item name="reason" label="Lý do" rules={[{ required: true, message: 'Chọn lý do' }]}>
          <Select placeholder="Chọn lý do" options={reasons} />
        </Form.Item>
        <Form.Item name="note" label="Ghi chú" rules={[{ required: !!noteRequiredFor && reason === noteRequiredFor, message: 'Nhập ghi chú' }]} style={{ marginBottom: 0 }}>
          <Input.TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
