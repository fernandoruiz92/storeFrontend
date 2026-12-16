import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@presentation/App';
import { createAppStore } from '@infrastructure/store';
import { env } from '@config/env';
import { createContainer } from '@infrastructure/container';
import '@presentation/styles/global.css';

const container = createContainer(env);
const store = createAppStore({ container });

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App container={container} store={store} />
  </StrictMode>,
);
