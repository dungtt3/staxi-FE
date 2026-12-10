import { AppRoot } from '@staxi/basis';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../routes';

/** Test helper: renders the app routes at `path` with a 390 px viewport (phone). */
export function renderWeb(path: string, width = 390) {
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppRoot>
      <RouterProvider router={router} />
    </AppRoot>,
  );
  return router;
}
