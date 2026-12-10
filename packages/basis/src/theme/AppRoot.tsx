import { APIProvider } from '@vis.gl/react-google-maps';
import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import type { ReactNode } from 'react';
import { useDevice } from '../layout/useDevice';
import { MapConfigContext, type MapConfig } from '../map/MapConfig';

dayjs.locale('vi');

export interface AppRootProps {
  children: ReactNode;
  /** Google Maps settings; omit for apps without maps. */
  maps?: MapConfig;
}

/**
 * L1 App: antd default theme with the Vietnamese locale, `App` (for `message`, `notification`, `modal`)
 * and large controls on mobile. Wrap every app once.
 */
export function AppRoot({ children, maps = {} }: AppRootProps) {
  const device = useDevice();
  const content = (
    <ConfigProvider locale={viVN} componentSize={device.mobile ? 'large' : undefined}>
      <App>{children}</App>
    </ConfigProvider>
  );
  return (
    <MapConfigContext.Provider value={maps}>
      {maps.apiKey ? (
        <APIProvider apiKey={maps.apiKey} language="vi" region="VN">
          {content}
        </APIProvider>
      ) : (
        content
      )}
    </MapConfigContext.Provider>
  );
}
