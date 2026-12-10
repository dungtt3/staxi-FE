import { DownOutlined } from '@ant-design/icons';
import { Badge, Button, Dropdown, Flex } from 'antd';
import { useTenant, useTenantSwitch } from '../tenant/TenantContext';

export interface TenantSwitchProps {
  /** Show the short name (mobile header). */
  short?: boolean;
  /** Full-width outlined button (mobile Drawer). */
  block?: boolean;
}

/** Shows the working tenant with its colour; switching confirms when there are unsaved edits. */
export function TenantSwitch({ short, block }: TenantSwitchProps) {
  const { tenant, tenants } = useTenant();
  const switchTenant = useTenantSwitch();
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        selectable: true,
        selectedKeys: [tenant.id],
        onClick: (e) => void switchTenant(e.key),
        items: [
          {
            type: 'group',
            label: 'Đổi chi nhánh',
            children: tenants.map((t) => ({
              key: t.id,
              label: (
                <Flex gap={8} align="center">
                  <Badge color={t.color} />
                  {t.name}
                </Flex>
              ),
            })),
          },
        ],
      }}
    >
      <Button type={block ? 'default' : 'text'} block={block} style={{ maxWidth: block ? undefined : 260, justifyContent: block ? 'space-between' : undefined }} aria-label={`Chi nhánh: ${tenant.name}`}>
        <Badge color={tenant.color} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 500 }}>{short ? tenant.shortName : tenant.name}</span>
        <DownOutlined style={{ fontSize: 10 }} />
      </Button>
    </Dropdown>
  );
}
