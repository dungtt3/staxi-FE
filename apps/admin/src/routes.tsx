import { BellOutlined, SearchOutlined } from '@ant-design/icons';
import { AppShell, TenantProvider, useDevice } from '@staxi/basis';
import { Avatar, Badge, Button, Input, theme } from 'antd';
import { createBrowserRouter, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { TENANTS } from './mock/tenants';
import { NAV, parentKeyOf } from './nav';
import { NotFoundPage } from './pages/NotFoundPage';
import { TrackingPage } from './pages/TrackingPage';
import { VehiclesPage } from './pages/VehiclesPage';

function HeaderExtra() {
  const device = useDevice();
  const { token } = theme.useToken();
  return (
    <>
      {device.mobile ? <Button type="text" icon={<SearchOutlined />} aria-label="Tìm kiếm" /> : <Input.Search placeholder="Tìm kiếm…" style={{ maxWidth: 280 }} allowClear />}
      <Badge count={3} size="small" offset={[-6, 6]}>
        <Button type="text" icon={<BellOutlined />} aria-label="Thông báo" />
      </Badge>
      <Avatar style={{ background: token.colorPrimary, flex: 'none' }}>NV</Avatar>
    </>
  );
}

/** Full-bleed pages fill the viewport under the header, so the Shell shows no footer there. */
const FULL_BLEED = new Set(['/tracking']);

function ShellLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <TenantProvider tenants={TENANTS}>
      <AppShell
        brand={{ name: 'Basis' }}
        nav={NAV}
        selectedKey={location.pathname}
        openKeys={parentKeyOf(location.pathname)}
        onNavigate={(key) => navigate(key)}
        headerExtra={<HeaderExtra />}
        footer={FULL_BLEED.has(location.pathname) ? undefined : 'Basis · Ant Design 6'}
      >
        <Outlet />
      </AppShell>
    </TenantProvider>
  );
}

export const router = createBrowserRouter([
  {
    element: <ShellLayout />,
    children: [
      { index: true, element: <Navigate to="/catalog/vehicles" replace /> },
      { path: 'catalog/vehicles', element: <VehiclesPage /> },
      { path: 'tracking', element: <TrackingPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
