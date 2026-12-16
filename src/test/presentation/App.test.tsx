import { render, screen } from '@testing-library/react';
import { PERSISTENCE_KEY } from '@infrastructure/persistence.middleware';
import { MemoryStorage } from '../memory-storage';
import { createTestContainer } from '../test-container';
import { App } from '@presentation/App';
import { createAppStore } from '@infrastructure/store';

describe('App', () => {
  beforeEach(() => window.history.pushState({}, '', '/'));

  it('renders the catalog at /', async () => {
    const container = createTestContainer();
    render(<App container={container} store={createAppStore({ container })} />);
    expect(screen.getByRole('link', { name: 'Store' })).toBeInTheDocument();
    expect(await screen.findAllByRole('article')).toHaveLength(2);
  });

  it('starts with the initial state when store:v1 is corrupt', async () => {
    const storage = new MemoryStorage();
    storage.save(PERSISTENCE_KEY, '{corrupt');
    const container = createTestContainer({ storage });
    const store = createAppStore({ container });
    render(<App container={container} store={store} />);
    expect(store.getState().checkout.selectedProductId).toBeNull();
    expect(await screen.findAllByRole('article')).toHaveLength(2);
  });

  it('redirects unknown routes to the catalog', async () => {
    window.history.pushState({}, '', '/does-not-exist');
    const container = createTestContainer();
    render(<App container={container} store={createAppStore({ container })} />);
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });
});
