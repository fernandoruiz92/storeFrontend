import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { formatMoney } from '../format-money';
import { useAppDispatch, useAppSelector } from '../hooks';
import { clearSelection, selectSelectedProductId } from '../state/checkout.slice';
import { fetchProducts, selectProductById, selectProductStatus } from '../state/product.slice';
import styles from './CheckoutPage.module.css';

/**
 * Placeholder until the checkout spec lands. Shows the selected product, which survives
 * a page reload because the checkout slice is persisted and products are fetched again.
 */
export function CheckoutPage() {
  const dispatch = useAppDispatch();
  const selectedProductId = useAppSelector(selectSelectedProductId);
  const product = useAppSelector((state) => selectProductById(state, selectedProductId));
  const status = useAppSelector(selectProductStatus);

  useEffect(() => {
    if (selectedProductId && !product && status === 'idle') {
      void dispatch(fetchProducts());
    }
  }, [dispatch, selectedProductId, product, status]);

  useEffect(() => {
    // The stored selection points to a product that no longer exists.
    if (selectedProductId && !product && status === 'succeeded') {
      dispatch(clearSelection());
    }
  }, [dispatch, selectedProductId, product, status]);

  if (!selectedProductId) {
    return <Navigate to="/" replace />;
  }

  return (
    <section className={styles.page} aria-labelledby="checkout-title">
      <h1 id="checkout-title" className={styles.title}>
        Pago con tarjeta
      </h1>

      {product && (
        <>
          <p className={styles.muted}>Producto seleccionado</p>
          <p className={styles.product}>{product.name}</p>
          <p>{formatMoney(product.price)}</p>
          <p className={styles.muted}>El formulario de pago llegará en la siguiente versión.</p>
        </>
      )}

      {!product && status === 'failed' && (
        <div role="alert" className={styles.actions}>
          <p>No pudimos cargar el producto seleccionado.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => void dispatch(fetchProducts())}
          >
            Reintentar
          </button>
        </div>
      )}

      {!product && status !== 'failed' && <p role="status">Cargando producto…</p>}

      <div className={styles.actions}>
        <Link to="/">Volver al catálogo</Link>
      </div>
    </section>
  );
}
