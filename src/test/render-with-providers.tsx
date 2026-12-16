import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { type AppStore, createAppStore, type RootState } from '@infrastructure/store';
import { DependenciesProvider } from '@presentation/DependenciesContext';
import { createTestContainer, type TestContainer } from './test-container';

export type RenderWithProvidersOptions = Omit<RenderOptions, 'wrapper'> & {
  /** Initial URL. Defaults to "/". */
  route?: string;
  /** Routes to mount. Defaults to a catch-all route that renders `ui`. */
  routes?: RouteObject[];
  /** DI container. Named `dependencies` because RTL already uses `container`. */
  dependencies?: TestContainer;
  preloadedState?: Partial<RootState>;
  store?: AppStore;
};

/** Mounts `ui` with the Redux store, the DI container and a memory router. */
export function renderWithProviders(
  ui: ReactElement | null,
  {
    route = '/',
    routes,
    dependencies = createTestContainer(),
    preloadedState,
    store = createAppStore({ container: dependencies, preloadedState }),
    ...renderOptions
  }: RenderWithProvidersOptions = {},
) {
  const router = createMemoryRouter(routes ?? [{ path: '*', element: ui }], {
    initialEntries: [route],
  });

  const result = render(
    <Provider store={store}>
      <DependenciesProvider value={dependencies}>
        <RouterProvider router={router} />
      </DependenciesProvider>
    </Provider>,
    renderOptions,
  );

  return { ...result, store, dependencies, router };
}
