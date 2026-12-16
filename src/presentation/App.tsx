import { useState } from 'react';
import { Provider } from 'react-redux';
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  RouterProvider,
  type RouteObject,
} from 'react-router-dom';
import type { Container } from '@infrastructure/container';
import type { AppStore } from '@infrastructure/store';
import styles from './App.module.css';
import { DependenciesProvider } from './DependenciesContext';
import { CheckoutPage } from './pages/CheckoutPage';
import { ProductListPage } from './pages/ProductListPage';

export function AppLayout() {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand}>
            Store
          </Link>
        </div>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <ProductListPage /> },
      { path: 'checkout', element: <CheckoutPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

type AppProps = {
  container: Container;
  store: AppStore;
};

export function App({ container, store }: AppProps) {
  const [router] = useState(() => createBrowserRouter(appRoutes));

  return (
    <Provider store={store}>
      <DependenciesProvider value={container}>
        <RouterProvider router={router} />
      </DependenciesProvider>
    </Provider>
  );
}
