import { Link, Navigate } from 'react-router-dom';
import { formatMoney } from '../format-money';
import { useAppSelector } from '../hooks';
import { selectSelectedProduct } from '../state/checkout.slice';
import styles from './CheckoutPage.module.css';

/**
 * Placeholder until the checkout spec lands. Shows the copy of the selected product kept in
 * the checkout slice, which survives a page reload because that slice is persisted.
 */
export function CheckoutPage() {
  const product = useAppSelector(selectSelectedProduct);

  if (!product) {
    return <Navigate to="/" replace />;
  }

  return (
    <section className={styles.page} aria-labelledby="checkout-title">
      <h1 id="checkout-title" className={styles.title}>
        Pago con tarjeta
      </h1>
      <p className={styles.muted}>Producto seleccionado</p>
      <p className={styles.product}>{product.name}</p>
      <p>{formatMoney(product.price)}</p>
      <p className={styles.muted}>El formulario de pago llegará en la siguiente versión.</p>
      <div className={styles.actions}>
        <Link to="/">Volver al catálogo</Link>
      </div>
    </section>
  );
}
