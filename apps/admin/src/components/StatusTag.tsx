import type { StatusDef } from '@staxi/basis';
import { Tag } from 'antd';

/** A status as a Tag (word + colour), for title rows and dense cards. */
export function StatusTag({ def }: { def: StatusDef }) {
  const color = def.badge === 'default' ? undefined : def.badge;
  return <Tag color={color} style={{ marginInlineEnd: 0 }}>{def.label}</Tag>;
}
