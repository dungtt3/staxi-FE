import { AccountBookOutlined, BarChartOutlined, CarOutlined, DashboardOutlined, DatabaseOutlined, EnvironmentOutlined, SettingOutlined, WalletOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';

/** Menu keys are route paths. Items without a page yet are disabled until their plan lands. */
export const NAV: NonNullable<MenuProps['items']> = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan' },
  { key: '/tracking', icon: <EnvironmentOutlined />, label: 'Theo dõi xe' },
  { key: '/shipments', icon: <CarOutlined />, label: 'Chuyến hàng' },
  {
    key: 'catalog',
    icon: <DatabaseOutlined />,
    label: 'Danh mục',
    children: [
      { key: '/catalog/vehicles', label: 'Xe' },
      { key: '/catalog/drivers', label: 'Tài xế' },
      { key: '/catalog/customers', label: 'Khách hàng' },
    ],
  },
  {
    key: 'accounting',
    icon: <AccountBookOutlined />,
    label: 'Kế toán',
    children: [
      { key: '/accounting/receivables', label: 'Công nợ' },
      { key: '/accounting/invoices', label: 'Hoá đơn' },
    ],
  },
  { key: '/wallet', icon: <WalletOutlined />, label: 'Ví', disabled: true },
  { key: '/reports', icon: <BarChartOutlined />, label: 'Báo cáo', disabled: true },
  { key: '/settings', icon: <SettingOutlined />, label: 'Cấu hình', disabled: true },
];

/** Parent submenu of a route, so the Sider opens it. */
export function parentKeyOf(path: string): string[] {
  if (path.startsWith('/catalog/')) return ['catalog'];
  if (path.startsWith('/accounting/')) return ['accounting'];
  return [];
}

/** Menu key for a route: detail pages select their list (`/shipments/:id` → `/shipments`). */
export function selectedKeyOf(path: string): string {
  if (path.startsWith('/shipments/')) return '/shipments';
  if (path.startsWith('/accounting/invoices/')) return '/accounting/invoices';
  return path;
}
