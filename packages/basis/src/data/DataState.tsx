import { CloseCircleOutlined, InboxOutlined, LockOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Skeleton, Space, Typography, type TableProps } from 'antd';
import type { ReactNode } from 'react';
import { formatTime } from '../format';

export interface StateBlockProps {
  icon?: ReactNode;
  iconColor?: string;
  title: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
}

/** Centred message for empty, error and permission states (inside tables, maps, panels). */
export function StateBlock({ icon, iconColor, title, text, actions }: StateBlockProps) {
  return (
    <Flex vertical align="center" gap={8} style={{ padding: '24px 16px', textAlign: 'center' }} role="status">
      {icon && <div style={{ fontSize: 36, lineHeight: 1, color: iconColor ?? '#bfbfbf' }}>{icon}</div>}
      <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
      {text && <Typography.Text type="secondary" style={{ maxWidth: 380 }}>{text}</Typography.Text>}
      {actions && <Space wrap style={{ marginTop: 4, justifyContent: 'center' }}>{actions}</Space>}
    </Flex>
  );
}

export type DataStatus = 'loading' | 'refreshing' | 'ready' | 'empty' | 'noResults' | 'error' | 'forbidden' | 'stale';

export interface DataStateOptions {
  status: DataStatus;
  /** Noun for messages, e.g. "xe", "chuyến hàng". */
  objectName: string;
  /** The search text or filter summary shown in "no results". */
  query?: string;
  /** First action for the empty state (e.g. an "Add" button). */
  emptyActions?: ReactNode;
  onRetry?: () => void;
  onClearFilters?: () => void;
  onRequestAccess?: () => void;
  /** Details shown in the error state. */
  error?: { code?: string | number; requestId?: string; at?: Date };
  /** Time of the data shown while stale. */
  staleAt?: Date;
  /** Missing permission name for the forbidden state. */
  permission?: string;
}

/** The message node for a non-ready state, or `null` when there is data to show. */
export function stateMessage(o: DataStateOptions): ReactNode {
  switch (o.status) {
    case 'empty':
      return <StateBlock icon={<InboxOutlined />} title={`Chưa có ${o.objectName} nào`} actions={o.emptyActions} />;
    case 'noResults':
      return (
        <StateBlock
          icon={<SearchOutlined />}
          title={o.query ? `Không tìm thấy ${o.objectName} khớp "${o.query}"` : `Không có ${o.objectName} khớp bộ lọc`}
          text="Thử từ khoá khác hoặc bỏ bớt bộ lọc."
          actions={o.onClearFilters && <Button onClick={o.onClearFilters}>Xoá bộ lọc</Button>}
        />
      );
    case 'error': {
      const details = [o.error?.code && `Mã lỗi ${o.error.code}`, o.error?.at && formatTime(o.error.at, true), o.error?.requestId && `req ${o.error.requestId}`].filter(Boolean).join(' · ');
      return (
        <StateBlock
          icon={<CloseCircleOutlined />}
          iconColor="#cf1322"
          title={`Không tải được ${o.objectName}`}
          text={details || undefined}
          actions={
            o.onRetry && (
              <Button type="primary" icon={<ReloadOutlined />} onClick={o.onRetry}>
                Thử lại
              </Button>
            )
          }
        />
      );
    }
    case 'forbidden':
      return (
        <StateBlock
          icon={<LockOutlined />}
          title={`Bạn chưa có quyền xem ${o.objectName}`}
          text={o.permission && `Cần quyền "${o.permission}".`}
          actions={o.onRequestAccess && <Button onClick={o.onRequestAccess}>Yêu cầu quyền</Button>}
        />
      );
    default:
      return null;
  }
}

/** Props to spread on an antd Table so it keeps its column headers in every state. */
export function tableStateProps(o: DataStateOptions): Pick<TableProps<object>, 'loading' | 'locale'> {
  const loading = o.status === 'loading' || o.status === 'refreshing';
  return { loading, locale: { emptyText: o.status === 'loading' ? <Skeleton active paragraph={{ rows: 3 }} style={{ padding: 16 }} /> : stateMessage(o) } };
}

export interface DataStateProps extends DataStateOptions {
  /** The content for `ready`, `refreshing` and `stale`. */
  children: ReactNode;
  /** Placeholder for `loading`; defaults to a Skeleton. */
  skeleton?: ReactNode;
}

/** Wraps a non-table data area (cards, lists, panels) and renders the right state. */
export function DataState(props: DataStateProps) {
  const { status, children, skeleton } = props;
  if (status === 'loading') return <>{skeleton ?? <Skeleton active paragraph={{ rows: 4 }} />}</>;
  const message = stateMessage(props);
  if (message) return <>{message}</>;
  if (status === 'stale') {
    return (
      <>
        <Alert
          type="warning"
          showIcon
          banner
          title={`Mất kết nối. Đang hiển thị dữ liệu lúc ${props.staleAt ? formatTime(props.staleAt, true) : 'trước đó'}.`}
          action={props.onRetry && <Button size="small" onClick={props.onRetry}>Thử ngay</Button>}
        />
        <div style={{ opacity: 0.7 }}>{children}</div>
      </>
    );
  }
  return <>{children}</>;
}
