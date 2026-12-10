import { PageContainer, Section, WebShell } from '@staxi/basis';
import { Result } from 'antd';
import { useInApp } from './bridge';
import { WEB_BRAND, WEB_WIDTH } from './common';

/** Unknown `/w/*` path: a WebView "not found" without any link into the admin Shell. */
export function WebNotFoundPage() {
  const { inApp } = useInApp();
  return (
    <WebShell title="Không tìm thấy trang" inApp={inApp} brandName={WEB_BRAND} contentWidth={WEB_WIDTH}>
      <PageContainer>
        <Section plain>
          <Result status="404" title="Không tìm thấy trang" subTitle="Đường dẫn không đúng hoặc đã hết hạn." />
        </Section>
      </PageContainer>
    </WebShell>
  );
}
