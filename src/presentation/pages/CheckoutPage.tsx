import { useEffect, useRef } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { hasErrors, validateCard } from '@domain/payment';
import { isAvailable } from '@domain/product';
import { PaymentFormModal } from '../components/PaymentFormModal';
import { PaymentResult } from '../components/PaymentResult';
import { PaymentSummary } from '../components/PaymentSummary';
import { formatMoney } from '../format-money';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  selectCard,
  selectCatalogSearch,
  selectCheckoutStep,
  selectSelectedProduct,
  setCheckoutStep,
} from '../state/checkout.slice';
import { PRODUCT_IMAGE_HEIGHT, PRODUCT_IMAGE_WIDTH } from '../components/ProductCard';
import styles from './CheckoutPage.module.css';

/**
 * Shows the copy of the selected product kept in the checkout slice (persisted, so it survives
 * a reload) and drives the card payment flow: form modal, summary, confirmation and result.
 * Without a product it goes back to the catalog, on the page and search it was chosen from.
 */
export function CheckoutPage() {
  const dispatch = useAppDispatch();
  const product = useAppSelector(selectSelectedProduct);
  const step = useAppSelector(selectCheckoutStep);
  const card = useAppSelector(selectCard);
  const catalog = { pathname: '/', search: useAppSelector(selectCatalogSearch) };
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const previousStep = useRef(step);

  // The card is never persisted: after a reload on summary or confirm it is gone, so go back to the form.
  const cardMissing = hasErrors(validateCard(card, new Date()));
  const showSummary = (step === 'summary' || step === 'confirm') && !cardMissing;

  useEffect(() => {
    if ((step === 'summary' || step === 'confirm') && cardMissing) {
      dispatch(setCheckoutStep('form'));
    }
  }, [step, cardMissing, dispatch]);

  // Return the focus to the pay button when the flow closes.
  useEffect(() => {
    if (step === 'idle' && previousStep.current !== 'idle') {
      payButtonRef.current?.focus();
    }
    previousStep.current = step;
  }, [step]);

  if (!product) {
    return <Navigate to={catalog} replace />;
  }

  return (
    <section className={styles.page} aria-labelledby="checkout-title">
      <h1 id="checkout-title" className={styles.title}>
        Pago con tarjeta
      </h1>
      <div className={styles.productRow}>
        <img
          className={styles.image}
          src={product.imageUrl}
          alt={product.name}
          width={PRODUCT_IMAGE_WIDTH}
          height={PRODUCT_IMAGE_HEIGHT}
        />
        <div className={styles.productInfo}>
          <p className={styles.muted}>Producto seleccionado</p>
          <p className={styles.product}>{product.name}</p>
          <p className={styles.price}>{formatMoney(product.price)}</p>
        </div>
      </div>
      <div className={styles.actions}>
        <button
          ref={payButtonRef}
          type="button"
          className={styles.payButton}
          disabled={!isAvailable(product)}
          onClick={() => dispatch(setCheckoutStep('form'))}
        >
          Pagar con tarjeta de crédito
        </button>
        <Link to={catalog}>Volver al catálogo</Link>
      </div>
      {step === 'form' && <PaymentFormModal />}
      {showSummary && <PaymentSummary />}
      {step === 'payment' && <PaymentResult />}
    </section>
  );
}
