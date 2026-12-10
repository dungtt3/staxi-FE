import { DisconnectOutlined, EnvironmentOutlined, ReloadOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { AdvancedMarker, APILoadingStatus, Map, useApiLoadingStatus, useMap } from '@vis.gl/react-google-maps';
import { Button, Flex, Skeleton, Typography } from 'antd';
import { useEffect, type CSSProperties } from 'react';
import { StateBlock } from '../data/DataState';
import { LIVE_STATUS, type LiveStatus } from '../status';
import { useMapConfig } from './MapConfig';

export interface MapVehicle {
  id: string;
  plate: string;
  lat: number;
  lng: number;
  status: LiveStatus;
}

export interface MapViewProps {
  vehicles: MapVehicle[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Called from the failed state: show positions as a list instead. */
  onShowList?: () => void;
  center?: { lat: number; lng: number };
  zoom?: number;
  /** Dim markers while realtime data is stale. */
  dim?: boolean;
  style?: CSSProperties;
}

const HANOI = { lat: 21.0285, lng: 105.8542 };

/** Marker: 20px circle in the live-status colour with a white ring; selected = bigger + halo + plate; offline = hollow. */
export function VehicleMarker({ plate, status, selected }: { plate: string; status: LiveStatus; selected?: boolean }) {
  const s = LIVE_STATUS[status];
  const size = selected ? 26 : 20;
  return (
    <Flex align="center" gap={6} style={{ transform: 'translateY(50%)' }}>
      <span
        role="img"
        aria-label={`${plate}: ${s.label}`}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: status === 'offline' ? '#fff' : s.color,
          border: `3px solid ${status === 'offline' ? s.color : '#fff'}`,
          boxShadow: selected ? `0 0 0 8px ${s.color}33` : '0 1px 3px rgba(0,0,0,0.3)',
        }}
      />
      {selected && <span style={{ background: '#fff', border: '1px solid #d9d9d9', borderRadius: 6, padding: '0 6px', fontWeight: 600, fontSize: 13 }}>{plate}</span>}
    </Flex>
  );
}

function Failed({ onShowList }: { onShowList?: () => void }) {
  return (
    <Flex align="center" justify="center" style={{ height: '100%', background: '#fafafa' }}>
      <StateBlock
        icon={<DisconnectOutlined />}
        iconColor="#cf1322"
        title="Không tải được Google Maps"
        text="Lỗi mạng hoặc khoá API. Vị trí xe vẫn được cập nhật."
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => window.location.reload()}>Thử lại</Button>
            {onShowList && <Button type="primary" icon={<UnorderedListOutlined />} onClick={onShowList}>Xem dạng danh sách</Button>}
          </>
        }
      />
    </Flex>
  );
}

/** Google's development map id: Advanced Markers work without a cloud style (set a real Map ID in production). */
const DEMO_MAP_ID = 'DEMO_MAP_ID';

/** Frames all vehicles when the set changes (e.g. another tenant) and pans to the selected one. */
function FitToVehicles({ vehicles, selectedId }: { vehicles: MapVehicle[]; selectedId?: string }) {
  const map = useMap();
  const ids = vehicles.map((v) => v.id).join('|');
  useEffect(() => {
    if (!map || vehicles.length === 0) return;
    if (vehicles.length === 1) {
      map.setCenter({ lat: vehicles[0].lat, lng: vehicles[0].lng });
      map.setZoom(14);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    vehicles.forEach((v) => bounds.extend({ lat: v.lat, lng: v.lng }));
    map.fitBounds(bounds, 64);
    // Refit only when the set of vehicles changes, not on every position tick.
  }, [map, ids]);
  useEffect(() => {
    const v = vehicles.find((x) => x.id === selectedId);
    if (map && v) map.panTo({ lat: v.lat, lng: v.lng });
  }, [map, selectedId]);
  return null;
}

/** Status words for the colours in use (status is never colour alone). */
function Legend({ vehicles }: { vehicles: MapVehicle[] }) {
  const used = (Object.keys(LIVE_STATUS) as LiveStatus[]).filter((k) => vehicles.some((v) => v.status === k));
  if (used.length === 0) return null;
  return (
    <Flex wrap gap={12} style={{ position: 'absolute', left: 8, bottom: 24, background: 'rgba(255,255,255,0.92)', borderRadius: 6, padding: '4px 8px', fontSize: 12, maxWidth: 'calc(100% - 72px)' }}>
      {used.map((k) => (
        <Flex key={k} align="center" gap={4}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: k === 'offline' ? '#fff' : LIVE_STATUS[k].color, border: `2px solid ${k === 'offline' ? LIVE_STATUS[k].color : '#fff'}`, boxShadow: '0 0 0 1px rgba(0,0,0,0.15)' }} />
          {LIVE_STATUS[k].label}
        </Flex>
      ))}
    </Flex>
  );
}

function GoogleMap(props: MapViewProps & { mapId?: string }) {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) return <Failed onShowList={props.onShowList} />;
  if (status !== APILoadingStatus.LOADED) {
    return (
      <Flex vertical align="center" justify="center" gap={12} style={{ height: '100%', background: '#e9eef3' }}>
        <Skeleton.Node active style={{ width: 64, height: 64 }}><EnvironmentOutlined style={{ fontSize: 28, color: '#bfbfbf' }} /></Skeleton.Node>
        <Typography.Text type="secondary">Đang tải bản đồ và vị trí {props.vehicles.length} xe…</Typography.Text>
      </Flex>
    );
  }
  return (
    <Map mapId={props.mapId || DEMO_MAP_ID} defaultCenter={props.center ?? HANOI} defaultZoom={props.zoom ?? 11} gestureHandling="greedy" disableDefaultUI={false} clickableIcons={false} style={{ width: '100%', height: '100%' }}>
      {props.vehicles.map((v) => (
        <AdvancedMarker key={v.id} position={{ lat: v.lat, lng: v.lng }} onClick={() => props.onSelect?.(v.id)} zIndex={v.id === props.selectedId ? 2 : 1}>
          <div style={{ opacity: props.dim ? 0.4 : 1 }}>
            <VehicleMarker plate={v.plate} status={v.status} selected={v.id === props.selectedId} />
          </div>
        </AdvancedMarker>
      ))}
      {!props.center && <FitToVehicles vehicles={props.vehicles} selectedId={props.selectedId} />}
    </Map>
  );
}

/**
 * Google Maps with status-coloured vehicle markers. Needs `AppRoot maps={{ apiKey, mapId }}`;
 * without a key (or when Google Maps fails to load) it shows the failed state with a list fallback.
 */
export function MapView(props: MapViewProps) {
  const { apiKey, mapId } = useMapConfig();
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: 200, overflow: 'hidden', filter: props.dim ? 'grayscale(0.6)' : undefined, ...props.style }}>
      {apiKey ? <GoogleMap {...props} mapId={mapId} /> : <Failed onShowList={props.onShowList} />}
      {apiKey && <Legend vehicles={props.vehicles} />}
    </div>
  );
}
