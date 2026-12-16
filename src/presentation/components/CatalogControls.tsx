import { useId } from 'react';
import { MAX_FILTER_LENGTH } from '@domain/product';
import styles from './CatalogControls.module.css';

type SearchBoxProps = {
  value: string;
  onChange: (value: string) => void;
};

export function SearchBox({ value, onChange }: SearchBoxProps) {
  const inputId = useId();

  return (
    <div className={styles.search} role="search">
      <label htmlFor={inputId} className="visually-hidden">
        Buscar productos
      </label>
      <input
        id={inputId}
        type="search"
        className={styles.searchInput}
        placeholder="Buscar por nombre, SKU o descripción"
        maxLength={MAX_FILTER_LENGTH}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

type PaginationProps = {
  page: number;
  totalPages: number;
  onPrevious: () => void;
  onNext: () => void;
};

export function Pagination({ page, totalPages, onPrevious, onNext }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav className={styles.pagination} aria-label="Paginación">
      <button type="button" className={styles.pageButton} disabled={page <= 1} onClick={onPrevious}>
        Anterior
      </button>
      <span className={styles.pageInfo}>
        Página {page} de {totalPages}
      </span>
      <button
        type="button"
        className={styles.pageButton}
        disabled={page >= totalPages}
        onClick={onNext}
      >
        Siguiente
      </button>
    </nav>
  );
}
