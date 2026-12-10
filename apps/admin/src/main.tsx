import { AppRoot } from '@staxi/basis';
import 'antd/dist/reset.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { routes } from './routes';

const router = createBrowserRouter(routes);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRoot maps={{ apiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || undefined, mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || undefined }}>
      <RouterProvider router={router} />
    </AppRoot>
  </StrictMode>,
);
