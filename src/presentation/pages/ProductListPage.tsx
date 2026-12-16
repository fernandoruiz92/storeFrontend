import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Product } from '@domain/product';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { useAppDispatch, useAppSelector } from '../hooks';
import { selectProduct } from '../state/checkout.slice';
import {
  fetchProducts,
  selectProductError,
  selectProducts,
  selectProductStatus,
} from '../state/product.slice';
import styles from './ProductListPage.module.css';

export const SKELETON_COUNT = 4;

export function ProductListPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const products = useAppSelector(selectProducts);
  const status = useAppSelector(selectProductStatus);
  const error = useAppSelector(selectProductError);

  const loadProducts = useCallback(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);

  // Products are not persisted: fetch fresh stock every time the catalog is opened.
  useEffect(loadProducts, [loadProducts]);

  const handlePay = (product: Product) => {
    dispatch(selectProduct(product.id));
    navigate('/checkout');
  };

  return (
    <section className={styles.page} aria-labelledby="catalog-title">
      <h1 id="catalog-title" className={styles.title}>
        Productos
      </h1>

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
          <button type="button" className={styles.retry} onClick={loadProducts}>
            Reintentar
          </button>
        </div>
      )}

      {status === 'succeeded' && products.length === 0 && (
        <div className={styles.message}>
          <p>No hay productos disponibles por ahora. Vuelve más tarde.</p>
        </div>
      )}

      {status === 'succeeded' && products.length > 0 && (
        <ul className={styles.grid}>
          {products.map((product) => (
            <li key={product.id} className={styles.item}>
              <ProductCard product={product} onPay={handlePay} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
