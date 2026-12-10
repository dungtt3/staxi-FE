import { BellOutlined, LogoutOutlined, SearchOutlined } from '@ant-design/icons';
import { AppShell, TenantProvider, useDevice } from '@staxi/basis';
import { Avatar, Badge, Button, Dropdown, Input, theme } from 'antd';
import { Navigate, Outlet, useLocation, useNavigate, type RouteObject } from 'react-router';
import { TENANTS } from './mock/tenants';
import { NAV, parentKeyOf, selectedKeyOf } from './nav';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { DriversPage } from './pages/DriversPage';
import { InvoiceDetailPage } from './pages/InvoiceDetailPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReceivablesPage } from './pages/ReceivablesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ShipmentDetailPage } from './pages/ShipmentDetailPage';
import { ShipmentsPage } from './pages/ShipmentsPage';
import { TrackingPage } from './pages/TrackingPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { WalletPage } from './pages/WalletPage';
import { signOut } from './services/auth';
import { WebDeliveryProofPage } from './web/WebDeliveryProofPage';
import { WebNotFoundPage } from './web/WebNotFoundPage';
import { WebPaymentPage } from './web/WebPaymentPage';
import { WebTrackingPage } from './web/WebTrackingPage';

function HeaderExtra() {
  const device = useDevice();
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const account = {
    items: [{ key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất' }],
    onClick: async ({ key }: { key: string }) => {
      if (key !== 'logout') return;
      await signOut();
      navigate('/login', { replace: true });
    },
  };
  return (
    <>
      {device.mobile ? <Button type="text" icon={<SearchOutlined />} aria-label="Tìm kiếm" /> : <Input.Search placeholder="Tìm kiếm…" style={{ maxWidth: 280 }} allowClear />}
      <Badge count={3} size="small" offset={[-6, 6]}>
        <Button type="text" icon={<BellOutlined />} aria-label="Thông báo" />
      </Badge>
      <Dropdown menu={account} trigger={['click']} placement="bottomRight">
        <Button type="text" shape="circle" aria-label="Tài khoản" style={{ padding: 0, flex: 'none' }}>
          <Avatar style={{ background: token.colorPrimary }}>NV</Avatar>
        </Button>
      </Dropdown>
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
        selectedKey={selectedKeyOf(location.pathname)}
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

/** App routes; `main.tsx` mounts them in a browser router, tests in a memory router. */
export const routes: RouteObject[] = [
  /** Auth layout: no Shell. Mock sign-in only; there is no route guard. */
  { path: 'login', element: <LoginPage /> },
  /** WebView pages: `WebShell` instead of the Shell, no tenant switcher (the tenant comes from the object). */
  {
    path: 'w',
    children: [
      { index: true, element: <WebNotFoundPage /> },
      { path: 'track/:code', element: <WebTrackingPage /> },
      { path: 'delivery/:shipmentId', element: <WebDeliveryProofPage /> },
      { path: 'pay/:invoiceId', element: <WebPaymentPage /> },
      { path: '*', element: <WebNotFoundPage /> },
    ],
  },
  {
    element: <ShellLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'shipments', element: <ShipmentsPage /> },
      { path: 'shipments/:id', element: <ShipmentDetailPage /> },
      { path: 'catalog/vehicles', element: <VehiclesPage /> },
      { path: 'catalog/drivers', element: <DriversPage /> },
      { path: 'catalog/customers', element: <CustomersPage /> },
      { path: 'accounting/receivables', element: <ReceivablesPage /> },
      { path: 'accounting/invoices', element: <InvoicesPage /> },
      { path: 'accounting/invoices/:id', element: <InvoiceDetailPage /> },
      { path: 'wallet', element: <WalletPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'tracking', element: <TrackingPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
