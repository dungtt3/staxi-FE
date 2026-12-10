import { Card, type CardProps } from 'antd';
import type { CSSProperties, ReactNode } from 'react';
import { Content } from './Content';
import { useDevice } from './useDevice';

export interface SectionProps {
  title?: ReactNode;
  extra?: ReactNode;
  /** No body padding (full-bleed Table). */
  flush?: boolean;
  /** Borderless card. */
  plain?: boolean;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
  /** Escape hatch for other Card props (`loading`, `actions`, …). */
  cardProps?: Omit<CardProps, 'title' | 'extra' | 'children' | 'style' | 'className'>;
}

/** L4 Section: a Card region in the page grid; its body is the L5 Content. Never nest Sections. */
export function Section({ title, extra, flush, plain, style, className, children, cardProps }: SectionProps) {
  const device = useDevice();
  return (
    <Card
      {...cardProps}
      title={title}
      extra={extra}
      variant={plain ? 'borderless' : undefined}
      style={style}
      className={className}
      styles={{ body: { padding: flush ? 0 : device.mobile ? 16 : 24 }, header: device.mobile ? { padding: '0 16px' } : undefined }}
    >
      <Content>{children}</Content>
    </Card>
  );
}
