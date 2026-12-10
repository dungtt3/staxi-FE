import { AccountBookOutlined, BarChartOutlined, CarOutlined, DashboardOutlined, DatabaseOutlined, EnvironmentOutlined, SettingOutlined, WalletOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';

/** Menu keys are route paths. Items without a page yet are disabled until their plan lands. */
export const NAV: NonNullable<MenuProps['items']> = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan', disabled: true },
  { key: '/tracking', icon: <EnvironmentOutlined />, label: 'Theo dõi xe' },
  { key: '/shipments', icon: <CarOutlined />, label: 'Chuyến hàng', disabled: true },
  {
    key: 'catalog',
    icon: <DatabaseOutlined />,
    label: 'Danh mục',
    children: [
      { key: '/catalog/vehicles', label: 'Xe' },
      { key: '/catalog/drivers', label: 'Tài xế', disabled: true },
      { key: '/catalog/customers', label: 'Khách hàng', disabled: true },
    ],
  },
  { key: 'accounting', icon: <AccountBookOutlined />, label: 'Kế toán', disabled: true },
  { key: '/wallet', icon: <WalletOutlined />, label: 'Ví', disabled: true },
  { key: '/reports', icon: <BarChartOutlined />, label: 'Báo cáo', disabled: true },
  { key: '/settings', icon: <SettingOutlined />, label: 'Cấu hình', disabled: true },
];

/** Parent submenu of a route, so the Sider opens it. */
export function parentKeyOf(path: string): string[] {
  return path.startsWith('/catalog/') ? ['catalog'] : [];
}
