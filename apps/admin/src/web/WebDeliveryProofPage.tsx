import { CameraOutlined, DeleteOutlined } from '@ant-design/icons';
import { PageContainer, Section, SHIPMENT_STATUS, WebShell } from '@staxi/basis';
import { Alert, Button, Flex, Form, Input, Result, Typography, theme } from 'antd';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useParams } from 'react-router';
import { StatusTag } from '../components/StatusTag';
import { tenantDateTime } from '../mock/shipments';
import { DELIVERABLE, getDeliveryTask, MAX_POD_PHOTOS, markDelivered, type DeliveryTask } from '../services/shipments';
import { canPickImage, closeWebView, pickImages, useInApp, useOnline } from './bridge';
import { TOUCH, WEB_BRAND, WEB_WIDTH, WebLoadState, useWebLoad } from './common';
import { clearDraft, loadDraft, photoDataUrl, photoFromDataUrl, photoFromFile, releasePhoto, saveDraft, type PodPhoto } from './photos';

const TITLE = 'Xác nhận giao hàng';

interface PodValues {
  receiverName?: string;
  note?: string;
}

type Phase = 'edit' | 'queued' | 'submitting' | 'done';

/** WebView: the driver app confirms a delivery with receiver name, 1–3 photos and a note; works offline. */
export function WebDeliveryProofPage() {
  const { shipmentId = '' } = useParams();
  const { inApp } = useInApp();
  const online = useOnline();
  const fetch = useCallback(() => getDeliveryTask(shipmentId), [shipmentId]);
  const { data: task, status, error, reload } = useWebLoad<DeliveryTask>(fetch);
  const deliverable = !!task && DELIVERABLE.includes(task.status);
  const { token } = theme.useToken();
  const [form] = Form.useForm<PodValues>();
  const receiver = Form.useWatch('receiverName', form);
  const note = Form.useWatch('note', form);
  const [photos, setPhotos] = useState<PodPhoto[]>([]);
  const [photosTouched, setPhotosTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>('edit');
  const [submitError, setSubmitError] = useState<string>();
  const [storageFull, setStorageFull] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cache = useRef(new Map<string, string>());
  const photosRef = useRef<PodPhoto[]>([]);
  photosRef.current = photos;
  const restored = useRef(false);
  /** The stored draft (if any) has been applied to the form; nothing is saved before that. */
  const [restoreApplied, setRestoreApplied] = useState(false);
  const saveSeq = useRef(0);

  // Revoke preview object URLs when the page goes away.
  useEffect(() => () => photosRef.current.forEach(releasePhoto), []);

  // Restore a draft kept while offline (once the shipment is known to be deliverable);
  // a shipment delivered or cancelled elsewhere drops its stored draft.
  useEffect(() => {
    if (restored.current || status !== 'ready') return;
    restored.current = true;
    if (!deliverable) {
      clearDraft(shipmentId);
      return;
    }
    const draft = loadDraft(shipmentId);
    if (draft) {
      form.setFieldsValue({ receiverName: draft.receiverName, note: draft.note });
      setPhotos(draft.photos.map(photoFromDataUrl));
      if (draft.queued) setPhase('queued');
    }
    setRestoreApplied(true);
  }, [status, deliverable, shipmentId, form]);

  const valid = !!receiver?.trim() && photos.length > 0;

  const buildDraft = useCallback(async (queued: boolean) => {
    const values = form.getFieldsValue();
    const data = await Promise.all(photosRef.current.map((p) => photoDataUrl(p, cache.current)));
    return { receiverName: values.receiverName ?? '', note: values.note || undefined, photos: data, queued };
  }, [form]);

  // While offline, keep what is being typed in localStorage.
  useEffect(() => {
    if (online || !restoreApplied || !deliverable || phase === 'done' || phase === 'submitting') return;
    const n = ++saveSeq.current;
    void buildDraft(phase === 'queued').then((draft) => {
      if (n !== saveSeq.current) return;
      // Never replace a stored draft with an empty form.
      if (!draft.receiverName.trim() && !draft.note && !draft.photos.length) return;
      setStorageFull(!saveDraft(shipmentId, draft));
    });
  }, [online, restoreApplied, deliverable, phase, receiver, note, photos, shipmentId, buildDraft]);

  const send = useCallback(async () => {
    setPhase('submitting');
    setSubmitError(undefined);
    saveSeq.current++;
    try {
      const draft = await buildDraft(false);
      await markDelivered(shipmentId, { receiverName: draft.receiverName, photos: draft.photos, note: draft.note });
      clearDraft(shipmentId);
      setPhase('done');
      if (inApp) closeWebView();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Không gửi được xác nhận giao hàng');
      setPhase('edit');
      // Keep the data: if a queued draft was stored, it stays (no longer queued).
      const kept = loadDraft(shipmentId);
      if (kept) saveDraft(shipmentId, { ...kept, queued: false });
    }
  }, [buildDraft, shipmentId, inApp]);

  // Back online with a queued submit: send it.
  useEffect(() => {
    if (online && phase === 'queued') void send();
  }, [online, phase, send]);

  const submit = async () => {
    setPhotosTouched(true);
    try {
      await form.validateFields();
    } catch {
      return;
    }
    if (!photosRef.current.length) return;
    if (!online) {
      const draft = await buildDraft(true);
      saveSeq.current++;
      setStorageFull(!saveDraft(shipmentId, draft));
      setPhase('queued');
      return;
    }
    await send();
  };

  /** Leaves the queued state to edit again; the draft stays stored, no longer queued. */
  const cancelQueued = () => {
    saveSeq.current++;
    const kept = loadDraft(shipmentId);
    if (kept) saveDraft(shipmentId, { ...kept, queued: false });
    setPhase('edit');
  };

  const addPhotos = (next: PodPhoto[]) => {
    setPhotosTouched(true);
    setPhotos((prev) => {
      const room = MAX_POD_PHOTOS - prev.length;
      next.slice(room).forEach(releasePhoto);
      return [...prev, ...next.slice(0, Math.max(0, room))];
    });
  };

  const onFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/') || !f.type);
    e.target.value = '';
    addPhotos(files.map(photoFromFile));
  };

  const pick = async () => {
    if (canPickImage(inApp)) {
      try {
        const images = await pickImages(MAX_POD_PHOTOS - photos.length);
        addPhotos(images.map(photoFromDataUrl));
      } catch {
        setSubmitError('Không mở được máy ảnh');
      }
    } else {
      fileInput.current?.click();
    }
  };

  const remove = (photo: PodPhoto) => {
    setPhotosTouched(true);
    releasePhoto(photo);
    cache.current.delete(photo.id);
    setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
  };

  let body;
  let footer;
  if (status === 'notFound') {
    body = (
      <PageContainer>
        <Section plain>
          <Result status="404" title="Không tìm thấy chuyến hàng" subTitle={`Không có chuyến hàng ${shipmentId}.`} />
        </Section>
      </PageContainer>
    );
  } else if (!task || status !== 'ready') {
    body = <WebLoadState status={status === 'error' ? 'error' : 'loading'} objectName="chuyến hàng" error={error} onRetry={() => void reload()} />;
  } else if (phase === 'done') {
    body = (
      <PageContainer>
        <Section plain>
          <Result status="success" title="Đã xác nhận giao hàng" subTitle={`Chuyến ${task.code} đã được ghi nhận giao thành công.`} />
        </Section>
      </PageContainer>
    );
    footer = inApp ? (
      <Button type="primary" size="large" block style={TOUCH} onClick={() => closeWebView()}>
        Đóng
      </Button>
    ) : undefined;
  } else if (!deliverable) {
    const delivered = task.status === 'delivered';
    body = (
      <PageContainer>
        <Section plain>
          <Result
            status={delivered ? 'success' : 'warning'}
            title={delivered ? 'Chuyến đã giao' : 'Chuyến chưa thể xác nhận giao'}
            subTitle={delivered && task.deliveredAt ? `${task.code} · giao lúc ${tenantDateTime(task.deliveredAt)}` : `${task.code} · ${SHIPMENT_STATUS[task.status].label}`}
          />
        </Section>
      </PageContainer>
    );
  } else {
    const photoError = photosTouched && photos.length === 0;
    body = (
      <PageContainer>
        <Section>
          <Flex vertical gap={8}>
            <Flex justify="space-between" align="center" gap={8} wrap>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {task.code}
              </Typography.Title>
              <StatusTag def={SHIPMENT_STATUS[task.status]} />
            </Flex>
            <Typography.Text strong>{task.customerName}</Typography.Text>
            <Typography.Text>Giao đến {task.dropoff}</Typography.Text>
            <Typography.Text type="secondary">
              {task.cargo} · Hạn giao {tenantDateTime(task.dueAt)}
            </Typography.Text>
          </Flex>
        </Section>
        {phase === 'queued' && <Alert type="info" showIcon role="status" title="Đã lưu trên máy. Xác nhận sẽ tự gửi khi có mạng." />}
        {submitError && <Alert type="error" showIcon role="alert" title={submitError} description="Thông tin đã nhập vẫn được giữ, bạn có thể gửi lại." />}
        {storageFull && <Alert type="warning" showIcon title="Không lưu được trên máy (bộ nhớ đầy). Đừng đóng trang khi chưa có mạng." />}
        <Section title="Thông tin giao hàng">
          <Form<PodValues> form={form} layout="vertical" size="large" requiredMark="optional" onValuesChange={() => {
            setSubmitError(undefined);
            setPhotosTouched(true);
          }} disabled={phase !== 'edit'}>
            <Form.Item name="receiverName" label="Người nhận" rules={[{ required: true, whitespace: true, message: 'Nhập tên người nhận' }]}>
              <Input autoComplete="name" maxLength={100} />
            </Form.Item>
            <Form.Item
              label={`Ảnh giao hàng (tối đa ${MAX_POD_PHOTOS})`}
              required
              validateStatus={photoError ? 'error' : undefined}
              help={photoError ? 'Chụp ít nhất 1 ảnh giao hàng' : undefined}
            >
              <Flex wrap gap={8}>
                {photos.map((p, i) => (
                  <div key={p.id} style={{ position: 'relative', width: 96, height: 96, borderRadius: token.borderRadius, overflow: 'hidden', border: `1px solid ${token.colorBorderSecondary}` }}>
                    <img src={p.url} alt={`Ảnh giao hàng ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <Button
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={`Xoá ảnh ${i + 1}`}
                      onClick={() => remove(p)}
                      disabled={phase !== 'edit'}
                      style={{ position: 'absolute', top: 2, right: 2, width: 44, height: 44 }}
                    />
                  </div>
                ))}
                {photos.length < MAX_POD_PHOTOS && (
                  <Button icon={<CameraOutlined />} onClick={() => void pick()} style={{ width: 96, height: 96 }} disabled={phase !== 'edit'}>
                    Chụp ảnh
                  </Button>
                )}
              </Flex>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                hidden
                aria-label="Chọn ảnh giao hàng"
                data-testid="pod-file"
                onChange={onFiles}
              />
            </Form.Item>
            <Form.Item name="note" label="Ghi chú" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={3} maxLength={500} />
            </Form.Item>
          </Form>
        </Section>
      </PageContainer>
    );
    footer =
      phase === 'queued' ? (
        <Flex gap={12}>
          <Button size="large" style={{ ...TOUCH, flex: 1 }} onClick={cancelQueued}>
            Huỷ gửi
          </Button>
          <Button type="primary" size="large" style={{ ...TOUCH, flex: 2 }} disabled>
            Chờ có mạng để gửi…
          </Button>
        </Flex>
      ) : (
        <Button type="primary" size="large" block style={TOUCH} disabled={!valid || phase !== 'edit'} loading={phase === 'submitting'} onClick={() => void submit()}>
          Xác nhận giao hàng
        </Button>
      );
  }

  return (
    <WebShell
      title={TITLE}
      inApp={inApp}
      brandName={WEB_BRAND}
      offline={!online}
      offlineText="Không có kết nối mạng. Thông tin đang nhập được lưu trên máy và sẽ gửi khi có mạng."
      footer={footer}
      contentWidth={WEB_WIDTH}
    >
      {body}
    </WebShell>
  );
}
