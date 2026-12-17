import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Product } from '@domain/product';
import { Pagination, SearchBox } from '../components/CatalogControls';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { useAppDispatch, useAppSelector, useDebouncedValue } from '../hooks';
import { selectProduct } from '../state/checkout.slice';
import {
  fetchProducts,
  selectProductError,
  selectProductMeta,
  selectProducts,
  selectProductStatus,
} from '../state/product.slice';
import styles from './ProductListPage.module.css';

export const SKELETON_COUNT = 5;
export const SEARCH_DEBOUNCE_MS = 300;

/** Absent -> 1. A positive integer -> that number. Anything else -> null (invalid). */
function parsePageParam(raw: string | null): number | null {
  if (raw === null) return 1;
  if (!/^\d+$/.test(raw)) return null;
  const page = Number(raw);
  return Number.isSafeInteger(page) && page >= 1 ? page : null;
}

/** Canonical query string of the catalog: page 1 and an empty filter are left out. */
function catalogSearch(page: number, filter: string): string {
  const params = new URLSearchParams();
  if (page > 1) params.set('page', String(page));
  if (filter) params.set('filter', filter);
  const search = params.toString();
  return search ? `?${search}` : '';
}

export function ProductListPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const page = parsePageParam(searchParams.get('page'));
  const filter = searchParams.get('filter') ?? '';

  const products = useAppSelector(selectProducts);
  const meta = useAppSelector(selectProductMeta);
  const status = useAppSelector(selectProductStatus);
  const error = useAppSelector(selectProductError);

  // The search box has local state, initialised from the URL and re-synced when the URL
  // filter changes from outside (Back button, "Limpiar búsqueda").
  const [searchText, setSearchText] = useState(filter);
  const [syncedFilter, setSyncedFilter] = useState(filter);
  if (filter !== syncedFilter) {
    setSyncedFilter(filter);
    if (searchText.trim() !== filter) setSearchText(filter);
  }
  const debouncedSearch = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS);

  const goTo = useCallback(
    (nextPage: number, nextFilter: string, replace: boolean) => {
      navigate({ search: catalogSearch(nextPage, nextFilter) }, { replace });
    },
    [navigate],
  );

  // Invalid page (?page=abc, 0, 1.5): drop it without requesting anything.
  useEffect(() => {
    if (page === null) goTo(1, filter, true);
  }, [page, filter, goTo]);

  // Search: once the typed text has settled, write it to the URL and go back to page 1.
  useEffect(() => {
    if (debouncedSearch !== searchText) return;
    const nextFilter = debouncedSearch.trim();
    if (nextFilter !== filter) goTo(1, nextFilter, true);
  }, [debouncedSearch, searchText, filter, goTo]);

  const loadProducts = useCallback(() => {
    if (page === null) return undefined;
    let active = true;
    void dispatch(fetchProducts({ page, filter: filter || undefined })).then((action) => {
      if (!active || !fetchProducts.fulfilled.match(action)) return;
      // Out of range (?page=9 with 3 pages): move to the last page.
      const { totalPages } = action.payload.meta;
      if (totalPages > 0 && page > totalPages) goTo(totalPages, filter, true);
    });
    return () => {
      active = false;
    };
  }, [dispatch, page, filter, goTo]);

  // Every change of page or filter in the URL requests that page.
  useEffect(loadProducts, [loadProducts]);

  const currentPage = page ?? 1;

  const handlePay = (product: Product) => {
    dispatch(selectProduct({ product, catalogSearch: catalogSearch(currentPage, filter) }));
    navigate('/checkout');
  };

  const handleClearSearch = () => {
    setSearchText('');
    goTo(1, '', true);
  };

  return (
    <section className={styles.page} aria-labelledby="catalog-title">
      <h1 id="catalog-title" className={styles.title}>
        Productos
      </h1>

      <SearchBox value={searchText} onChange={setSearchText} />

      {(status === 'idle' || status === 'loading') && (
        <>
          <p role="status" className="visually-hidden">
            Cargando productos…
          </p>
          <ul className={styles.grid} aria-busy="true">
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <li key={index} className={styles.item}>
                <ProductCardSkeleton />
              </li>
            ))}
          </ul>
        </>
      )}

      {status === 'failed' && (
        <div role="alert" className={`${styles.message} ${styles.error}`}>
          <p>
            <strong>No pudimos cargar los productos.</strong>
          </p>
          {error && <p>{error.message}</p>}
          <button type="button" className={styles.retry} onClick={() => loadProducts()}>
            Reintentar
          </button>
        </div>
      )}

      {status === 'succeeded' && products.length === 0 && filter !== '' && (
        <div className={styles.message}>
          <p>No encontramos productos para "{filter}".</p>
          <button type="button" className={styles.retry} onClick={handleClearSearch}>
            Limpiar búsqueda
          </button>
        </div>
      )}

      {status === 'succeeded' && products.length === 0 && filter === '' && (
        <div className={styles.message}>
          <p>No hay productos disponibles por ahora. Vuelve más tarde.</p>
        </div>
      )}

      {status === 'succeeded' && products.length > 0 && (
        <>
          <ul className={styles.grid}>
            {products.map((product) => (
              <li key={product.id} className={styles.item}>
                <ProductCard product={product} onPay={handlePay} />
              </li>
            ))}
          </ul>
          <Pagination
            page={currentPage}
            totalPages={meta?.totalPages ?? 0}
            onPrevious={() => goTo(currentPage - 1, filter, false)}
            onNext={() => goTo(currentPage + 1, filter, false)}
          />
        </>
      )}
    </section>
  );
}
