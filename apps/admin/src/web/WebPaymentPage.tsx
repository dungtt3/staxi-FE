import { LockOutlined } from '@ant-design/icons';
import { formatMoney, INVOICE_STATUS, PageContainer, Section, WebShell } from '@staxi/basis';
import { Alert, Button, Descriptions, Flex, Result, Typography } from 'antd';
import { useCallback, useState } from 'react';
import { useParams } from 'react-router';
import { StatusTag } from '../components/StatusTag';
import { getPublicInvoice, invoiceTitle, PAYABLE, payInvoiceOnline, type PublicInvoice } from '../services/invoices';
import { closeWebView, reportPayment, useInApp } from './bridge';
import { TOUCH, WEB_BRAND, WEB_WIDTH, WebLoadState, useWebLoad } from './common';

const TITLE = 'Thanh toán';
/** `2026-12-10` → `10/12/2026` (date strings are tenant-zone days). */
const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

type Step = 'summary' | 'gateway' | 'done';

/** WebView: a customer pays one invoice through a (mock) payment gateway; no card data on this page. */
export function WebPaymentPage() {
  const { invoiceId = '' } = useParams();
  const { inApp } = useInApp();
  const fetch = useCallback(() => getPublicInvoice(invoiceId), [invoiceId]);
  const { data: inv, setData, status, error, reload } = useWebLoad<PublicInvoice>(fetch);
  const [step, setStep] = useState<Step>('summary');
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string }>();
  const [paying, setPaying] = useState(false);
  const [paidAmount, setPaidAmount] = useState(0);

  const cancelGateway = () => {
    setStep('summary');
    setNotice({ type: 'info', text: 'Đã huỷ thanh toán' });
    reportPayment({ invoiceId, status: 'cancelled' }, inApp);
  };

  const confirmGateway = async () => {
    if (!inv) return;
    setPaying(true);
    try {
      const result = await payInvoiceOnline(inv.id, `GW-${Date.now().toString(36).toUpperCase()}`);
      /** What this payment added, as recorded by the service. */
      const amount = result.paid - inv.paid;
      setData(result);
      setPaidAmount(amount);
      setStep('done');
      setNotice(undefined);
      reportPayment({ invoiceId, status: result.status, amount }, inApp);
    } catch (e) {
      setStep('summary');
      setNotice({ type: 'error', text: e instanceof Error ? e.message : 'Thanh toán không thành công' });
      reportPayment({ invoiceId, status: 'failed' }, inApp);
    } finally {
      setPaying(false);
    }
  };

  let body;
  let footer;
  if (status === 'notFound') {
    body = (
      <PageContainer>
        <Section plain>
          <Result status="404" title="Không tìm thấy hoá đơn" subTitle="Đường dẫn thanh toán không đúng hoặc đã hết hạn." />
        </Section>
      </PageContainer>
    );
  } else if (!inv || status !== 'ready') {
    body = <WebLoadState status={status === 'error' ? 'error' : 'loading'} objectName="hoá đơn" error={error} onRetry={() => void reload()} />;
  } else if (step === 'done') {
    const settled = inv.status === 'paid';
    body = (
      <PageContainer>
        <Section plain>
          <Result
            status={settled ? 'success' : 'warning'}
            title={settled ? 'Thanh toán thành công' : 'Thanh toán chưa hoàn tất'}
            subTitle={`Đã thanh toán ${formatMoney(paidAmount)} cho hoá đơn ${invoiceTitle(inv)}. Trạng thái: ${INVOICE_STATUS[inv.status].label}.${settled ? '' : ` Còn phải thanh toán ${formatMoney(inv.due)}.`}`}
          />
        </Section>
      </PageContainer>
    );
    footer = inApp ? (
      <Button type="primary" size="large" block style={TOUCH} onClick={() => closeWebView()}>
        Đóng
      </Button>
    ) : undefined;
  } else if (!PAYABLE.includes(inv.status)) {
    const paid = inv.status === 'paid';
    body = (
      <PageContainer>
        <Section plain>
          <Result
            status={paid ? 'success' : 'warning'}
            title={paid ? 'Hoá đơn đã được thanh toán' : 'Hoá đơn đã huỷ'}
            subTitle={`Hoá đơn ${invoiceTitle(inv)} · ${inv.customerName}. Không cần thanh toán thêm.`}
          />
        </Section>
      </PageContainer>
    );
  } else if (step === 'gateway') {
    body = (
      <PageContainer>
        <Section>
          <Flex vertical gap={8} align="center" style={{ textAlign: 'center' }}>
            <LockOutlined style={{ fontSize: 28 }} />
            <Typography.Text type="secondary">Cổng thanh toán (mô phỏng)</Typography.Text>
            <Typography.Title level={2} style={{ margin: 0 }}>
              {formatMoney(inv.due)}
            </Typography.Title>
            <Typography.Text>Thanh toán cho {inv.sellerName}</Typography.Text>
            <Typography.Text type="secondary">Hoá đơn {invoiceTitle(inv)}</Typography.Text>
          </Flex>
        </Section>
        <Section>
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
            Đây là bước của cổng thanh toán. Thông tin thẻ hoặc tài khoản chỉ nhập tại cổng, không nhập trên trang này.
          </Typography.Paragraph>
        </Section>
      </PageContainer>
    );
    footer = (
      <Flex gap={12}>
        <Button size="large" style={{ ...TOUCH, flex: 1 }} onClick={cancelGateway} disabled={paying}>
          Huỷ
        </Button>
        <Button type="primary" size="large" style={{ ...TOUCH, flex: 2 }} loading={paying} onClick={() => void confirmGateway()}>
          Xác nhận thanh toán
        </Button>
      </Flex>
    );
  } else {
    body = (
      <PageContainer>
        <Section>
          <Flex vertical gap={8}>
            <Flex justify="space-between" align="center" gap={8} wrap>
              <Typography.Text type="secondary">Số tiền cần thanh toán</Typography.Text>
              <StatusTag def={INVOICE_STATUS[inv.status]} />
            </Flex>
            <Typography.Title level={2} style={{ margin: 0 }}>
              {formatMoney(inv.due)}
            </Typography.Title>
            <Typography.Text>Hạn thanh toán {dayLabel(inv.dueDate)}</Typography.Text>
          </Flex>
        </Section>
        {notice && <Alert type={notice.type} showIcon title={notice.text} role={notice.type === 'error' ? 'alert' : 'status'} />}
        <Section title="Hoá đơn">
          <Descriptions
            column={1}
            size="small"
            items={[
              { key: 'number', label: 'Số hoá đơn', children: invoiceTitle(inv) },
              { key: 'seller', label: 'Bên bán', children: inv.sellerName },
              { key: 'customer', label: 'Khách hàng', children: inv.customerName },
              { key: 'date', label: 'Ngày lập', children: dayLabel(inv.date) },
              { key: 'total', label: 'Tổng tiền', children: formatMoney(inv.total) },
              ...(inv.paid ? [{ key: 'paid', label: 'Đã thanh toán', children: formatMoney(inv.paid) }] : []),
            ]}
          />
        </Section>
      </PageContainer>
    );
    footer = (
      <Button
        type="primary"
        size="large"
        block
        style={TOUCH}
        onClick={() => {
          setNotice(undefined);
          setStep('gateway');
        }}
      >
        Thanh toán {formatMoney(inv.due)}
      </Button>
    );
  }

  return (
    <WebShell title={TITLE} inApp={inApp} brandName={WEB_BRAND} footer={footer} contentWidth={WEB_WIDTH}>
      {body}
    </WebShell>
  );
}
