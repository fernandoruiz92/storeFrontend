import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryStorage } from '../memory-storage';
import type { Container } from '@infrastructure/container';
import { DependenciesProvider, useDependencies } from '@presentation/DependenciesContext';

describe('DependenciesContext', () => {
  it('provides the container to components', () => {
    const container = { useCases: {}, storage: new MemoryStorage() } as unknown as Container;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DependenciesProvider value={container}>{children}</DependenciesProvider>
    );
    const { result } = renderHook(() => useDependencies(), { wrapper });
    expect(result.current).toBe(container);
  });

  it('throws a clear error outside the provider', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useDependencies())).toThrow(/DependenciesProvider/);
    spy.mockRestore();
  });
});
