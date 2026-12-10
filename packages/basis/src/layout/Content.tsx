import type { CSSProperties, ReactNode } from 'react';

/** L5 Content: the page's main content (Table, Form, Descriptions…). Owns no outer spacing. */
export function Content({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return <div style={style}>{children}</div>;
}
