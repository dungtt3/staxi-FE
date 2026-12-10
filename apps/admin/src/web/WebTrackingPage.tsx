import { PhoneOutlined } from '@ant-design/icons';
import { PageContainer, Section, SHIPMENT_STATUS, WebShell } from '@staxi/basis';
import { Button, Descriptions, Flex, Result, Timeline, Typography } from 'antd';
import { useCallback } from 'react';
import { useParams } from 'react-router';
import { StatusTag } from '../components/StatusTag';
import { tenantDateTime } from '../mock/shipments';
import { trackShipment } from '../services/shipments';
import { phoneLink, useInApp } from './bridge';
import { TOUCH, WEB_BRAND, WEB_WIDTH, WebLoadState, useWebLoad } from './common';

const TITLE = 'Theo dõi đơn';

/** WebView: public tracking of one shipment by code (link from SMS or the customer app). */
export function WebTrackingPage() {
  const { code = '' } = useParams();
  const { inApp } = useInApp();
  const fetch = useCallback(() => trackShipment(code), [code]);
  const { data: t, status, error, reload } = useWebLoad(fetch);

  const call = t?.driverPhone && t.driverFirstName ? phoneLink(t.driverPhone, inApp) : undefined;
  const footer = status === 'ready' && call ? (
    <Button type="primary" size="large" block icon={<PhoneOutlined />} style={TOUCH} href={call.href} onClick={call.onClick}>
      Gọi tài xế
    </Button>
  ) : undefined;

  let body;
  if (status === 'notFound') {
    body = (
      <PageContainer>
        <Section plain>
          <Result status="404" title="Không tìm thấy đơn hàng" subTitle={`Không có đơn hàng mã ${code}. Kiểm tra lại đường dẫn trong tin nhắn.`} />
        </Section>
      </PageContainer>
    );
  } else if (!t || status !== 'ready') {
    body = <WebLoadState status={status === 'error' ? 'error' : 'loading'} objectName="đơn hàng" error={error} onRetry={() => void reload()} />;
  } else {
    const def = SHIPMENT_STATUS[t.status];
    const done = t.status === 'delivered' && t.deliveredAt;
    body = (
      <PageContainer>
        <Section>
          <Flex vertical gap={8}>
            <Typography.Text type="secondary">{t.carrier}</Typography.Text>
            <Typography.Title level={3} style={{ margin: 0, color: def.color }} aria-label={`Trạng thái: ${def.label}`}>
              {def.label}
            </Typography.Title>
            <Typography.Text strong>{t.code}</Typography.Text>
            <Typography.Text>{done ? `Đã giao lúc ${tenantDateTime(t.deliveredAt!)}` : t.status === 'cancelled' ? 'Đơn hàng đã huỷ' : `Dự kiến giao trước ${tenantDateTime(t.dueAt)}`}</Typography.Text>
            <Typography.Text type="secondary">
              {t.cargo} · Giao đến {t.dropoff}
            </Typography.Text>
          </Flex>
        </Section>
        {t.driverFirstName && t.plate && (
          <Section title="Tài xế">
            <Descriptions
              column={1}
              size="small"
              items={[
                { key: 'driver', label: 'Tài xế', children: t.driverFirstName },
                { key: 'plate', label: 'Biển số', children: <Typography.Text strong>{t.plate}</Typography.Text> },
              ]}
            />
          </Section>
        )}
        <Section title="Hành trình">
          <Timeline
            items={[...t.events]
              .sort((a, b) => a.at.localeCompare(b.at))
              .reverse()
              .map((e) => ({
                key: e.id,
                color: SHIPMENT_STATUS[e.status].color,
                title: tenantDateTime(e.at),
                content: (
                  <Flex vertical gap={4} align="flex-start">
                    <Typography.Text strong>{e.title}</Typography.Text>
                    <StatusTag def={SHIPMENT_STATUS[e.status]} />
                  </Flex>
                ),
              }))}
          />
        </Section>
      </PageContainer>
    );
  }

  return (
    <WebShell title={TITLE} inApp={inApp} brandName={WEB_BRAND} footer={footer} contentWidth={WEB_WIDTH}>
      {body}
    </WebShell>
  );
}
