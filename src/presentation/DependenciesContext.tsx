import { createContext, useContext, type ReactNode } from 'react';
import type { Container } from '@infrastructure/container';

const DependenciesContext = createContext<Container | null>(null);

type DependenciesProviderProps = {
  value: Container;
  children: ReactNode;
};

export function DependenciesProvider({ value, children }: DependenciesProviderProps) {
  return <DependenciesContext.Provider value={value}>{children}</DependenciesContext.Provider>;
}

/** Gives components access to the use cases without importing infrastructure. */
export function useDependencies(): Container {
  const container = useContext(DependenciesContext);
  if (!container) {
    throw new Error('useDependencies must be used inside <DependenciesProvider>.');
  }
  return container;
}
