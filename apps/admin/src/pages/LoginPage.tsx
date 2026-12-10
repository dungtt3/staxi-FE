import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Section, useDevice } from '@staxi/basis';
import { Alert, Button, Form, Input, Typography, theme } from 'antd';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { signIn } from '../services/auth';

interface LoginValues {
  username: string;
  password: string;
}

/** LoginPage: auth layout without the Shell; brand panel from xl (≥ 1200); one Section with one Form. */
export function LoginPage() {
  const device = useDevice();
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const [form] = Form.useForm<LoginValues>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async ({ username, password }: LoginValues) => {
    setSubmitting(true);
    setError(undefined);
    try {
      await signIn(username, password);
      navigate('/dashboard', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đăng nhập được');
      form.setFieldValue('password', '');
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: token.colorBgLayout }}>
      {device.desktop && (
        <aside
          aria-label="Giới thiệu"
          style={{ flex: '0 0 44%', background: token.colorPrimary, color: token.colorTextLightSolid, padding: 48, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
        >
          <span style={{ fontWeight: 700, fontSize: 20 }}>Basis</span>
          <div>
            <Typography.Title level={2} style={{ color: token.colorTextLightSolid, marginTop: 0 }}>
              Quản lý vận tải trên một màn hình
            </Typography.Title>
            <Typography.Paragraph style={{ color: token.colorTextLightSolid, opacity: 0.85, fontSize: 16, marginBottom: 0 }}>
              Chuyến hàng, đội xe, công nợ và ví — theo từng chi nhánh.
            </Typography.Paragraph>
          </div>
          <span style={{ opacity: 0.75 }}>Basis · Ant Design 6</span>
        </aside>
      )}
      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: device.mobile ? 16 : 32 }}>
        <div style={{ width: '100%', maxWidth: 480 }}>
          {!device.desktop && <div style={{ fontWeight: 700, fontSize: 20, color: token.colorPrimary, marginBottom: 16, textAlign: 'center' }}>Basis</div>}
          <Section>
            <Typography.Title level={3} style={{ marginTop: 0 }}>
              Đăng nhập
            </Typography.Title>
            <Form<LoginValues> form={form} layout="vertical" size="large" requiredMark={false} onFinish={submit} onValuesChange={() => error && setError(undefined)}>
              {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 16 }} role="alert" />}
              <Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true, whitespace: true, message: 'Nhập tên đăng nhập' }]}>
                <Input prefix={<UserOutlined />} autoComplete="username" autoFocus />
              </Form.Item>
              <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
                <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
              </Form.Item>
              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" block loading={submitting}>
                  Đăng nhập
                </Button>
              </Form.Item>
            </Form>
          </Section>
        </div>
      </main>
    </div>
  );
}
