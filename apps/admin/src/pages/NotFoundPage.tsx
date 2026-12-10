import { PageContainer, Section } from '@staxi/basis';
import { Button, Result } from 'antd';
import { useNavigate } from 'react-router';

/** ErrorPage template: inside the Shell, one borderless Section with a Result. */
export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <PageContainer>
      <Section plain>
        <Result
          status="404"
          title="Không tìm thấy trang"
          subTitle="Trang bạn tìm không tồn tại hoặc đã bị chuyển đi."
          extra={[
            <Button key="home" type="primary" onClick={() => navigate('/')}>Về trang chủ</Button>,
            <Button key="back" onClick={() => navigate(-1)}>Quay lại</Button>,
          ]}
        />
      </Section>
    </PageContainer>
  );
}
