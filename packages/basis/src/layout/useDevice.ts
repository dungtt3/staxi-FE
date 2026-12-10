import { Grid } from 'antd';

export type DeviceKind = 'mobile' | 'tablet' | 'desktop';
export interface Device {
  kind: DeviceKind;
  /** < 768px (antd `md`): Drawer navigation, large controls, cards instead of tables. */
  mobile: boolean;
  /** 768–1199px: collapsed Sider (rail). */
  tablet: boolean;
  /** ≥ 1200px (antd `xl`): full Sider. */
  desktop: boolean;
}

type Breakpoints = Partial<Record<'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl', boolean>>;

export function deviceFromBreakpoints(bp: Breakpoints): Device {
  const mobile = !bp.md;
  const desktop = !!bp.xl;
  const tablet = !mobile && !desktop;
  return { kind: mobile ? 'mobile' : desktop ? 'desktop' : 'tablet', mobile, tablet, desktop };
}

/** The single place that turns the viewport into layout decisions. */
export function useDevice(): Device {
  return deviceFromBreakpoints(Grid.useBreakpoint());
}
