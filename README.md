# staxi-FE

Frontend monorepo for staxi web apps, built on the **Basis** design system — Ant Design 6 with its default theme, five nested layout layers, vi-VN formats and logistics patterns.

Design system (tokens, components, templates, rules): https://claude.ai/artifact/Bhwrmfz9exWeTD4sigycYF

## Structure

```
packages/basis   @staxi/basis — shared UI: layers, tenant, formats, statuses, data states, confirmations, Google Maps
apps/admin       @staxi/admin — admin web (Vite + React 19 + react-router)
```

`@staxi/basis` is consumed from source (`exports: ./src/index.ts`); apps compile it with their own Vite build.

## Getting started

Requires Node 22+ (24 recommended) and npm 11.

```bash
npm install
cp .env.example apps/admin/.env.local   # add a Google Maps key + Map ID to see the map
npm run dev                             # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Admin app dev server |
| `npm run build` | Typecheck + production build of the admin app |
| `npm run typecheck` | `tsc` for the package and the app |
| `npm test` | Vitest (jsdom) for all workspaces |

Without `VITE_GOOGLE_MAPS_API_KEY` the tracking page shows the "map failed" state with a list fallback.

## Screens (apps/admin)

| Route | Page |
|---|---|
| `/login` | Sign-in (no Shell; mock auth — password `sai` fails) |
| `/dashboard` | Tổng quan: KPIs, 7-day chart, recent shipments |
| `/tracking` | Theo dõi xe: Google Maps, list fallback |
| `/shipments`, `/shipments/:id` | Chuyến hàng: list, detail, Gán xe, Huỷ chuyến |
| `/catalog/vehicles`, `/catalog/drivers`, `/catalog/customers` | Danh mục: CRUD |
| `/accounting/receivables` | Công nợ: ledger, ageing, Đối soát |
| `/accounting/invoices`, `/accounting/invoices/:id` | Hoá đơn: list, document, Ghi nhận thanh toán, Huỷ hoá đơn |
| `/wallet` | Ví: balances, Nạp tiền (VietQR), Rút tiền with OTP (mock code `123456`), history |
| `/reports` | Báo cáo: period/branch filters, trend, summary, CSV / print |
| `/settings` | Cấu hình: grouped forms, unsaved-changes bar, history |
| `/w/track/:code`, `/w/delivery/:shipmentId`, `/w/pay/:invoiceId` | In-app WebView pages on `WebShell` (add `?app=driver\|customer` plus `window.StaxiBridge` for in-app mode) |

## Layers

Every page is `AppRoot` (L1) › `AppShell` or `WebShell` (L2) › `PageContainer` (L3) › `Section` (L4) › content (L5).

```tsx
<AppRoot maps={{ apiKey, mapId }}>
  <TenantProvider tenants={tenants}>
    <AppShell brand={{ name: 'Basis' }} nav={NAV} selectedKey={path} onNavigate={navigate}>
      <PageContainer title="Xe" breadcrumb={[...]} actions={<Button type="primary">Thêm xe</Button>}>
        <Section flush>
          <Table {...tableStateProps({ status, objectName: 'xe', onRetry })} … />
        </Section>
      </PageContainer>
    </AppShell>
  </TenantProvider>
</AppRoot>
```

- Layout decisions only through `useDevice()` (mobile < 768, tablet 768–1199, desktop ≥ 1200).
- Money and numbers through `formatMoney`, `formatNumber`, … (`1.250.000 ₫`, `95,8%`, real minus sign).
- Status words and colours from `LIVE_STATUS`, `ASSET_STATUS`, `SHIPMENT_STATUS`, `INVOICE_STATUS`, `WALLET_TX_STATUS`.
- Data areas through `DataState` / `tableStateProps` (loading, empty, no results, error, forbidden, stale).
- Confirmations through `useConfirm()` (`confirmDelete`, `confirmLeave`), `ReasonConfirmModal`, `TypedConfirmModal`.
- Edits that should block tenant switching call `useTenant().setDirty(true)`.

## Data

`apps/admin/src/services` holds typed services backed by in-memory mocks with latency. Replace their bodies with API calls and keep the signatures. Searching for `loi` in any list simulates a server error. All dates are compared in the tenant zone (+07:00).
