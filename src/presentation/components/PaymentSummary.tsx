import { type MouseEvent, useEffect, useRef } from 'react';
import {
  CARD_BRAND_LABEL,
  calculatePaymentSummary,
  detectCardBrand,
  maskCardNumber,
} from '@domain/payment';
import { formatMoney } from '../format-money';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  selectCard,
  selectCheckoutStep,
  selectDelivery,
  selectSelectedProduct,
  setCheckoutStep,
} from '../state/checkout.slice';
import styles from './PaymentSummary.module.css';

/**
 * Backdrop with the payment summary (step "summary") and the confirmation (step "confirm").
 * Esc and a click on the backdrop go back one level: confirm → summary → form.
 */
export function PaymentSummary() {
  const dispatch = useAppDispatch();
  const product = useAppSelector(selectSelectedProduct);
  const card = useAppSelector(selectCard);
  const delivery = useAppSelector(selectDelivery);
  const step = useAppSelector(selectCheckoutStep);
  const panelRef = useRef<HTMLDivElement>(null);

  const back = step === 'confirm' ? 'summary' : 'form';

  useEffect(() => {
    panelRef.current?.focus();
  }, [step]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch(setCheckoutStep(back));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dispatch, back]);

  if (!product) return null;

  const summary = calculatePaymentSummary(product);
  const brand = detectCardBrand(card.number);
  const total = formatMoney(summary.total);

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) dispatch(setCheckoutStep(back));
  };

  return (
    <div className={styles.backdrop} data-testid="payment-backdrop" onClick={handleBackdropClick}>
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-summary-title"
        tabIndex={-1}
      >
        {step === 'confirm' ? (
          <>
            <h2 id="payment-summary-title" className={styles.title}>
              Confirma tu pago
            </h2>
            <p className={styles.totalRow}>
              <span>Total</span>
              <span>{total}</span>
            </p>
            <p className={styles.notice}>
              La conexión con la pasarela de pagos llegará en la siguiente versión.
            </p>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled>
                Confirmar pago
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => dispatch(setCheckoutStep('summary'))}
              >
                Volver
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="payment-summary-title" className={styles.title}>
              Resumen del pago
            </h2>
            <dl className={styles.lines}>
              <div className={styles.line}>
                <dt className={styles.productName}>{product.name}</dt>
                <dd>{formatMoney(summary.productAmount)}</dd>
              </div>
              <div className={styles.line}>
                <dt>Tarifa base</dt>
                <dd>{formatMoney(summary.baseFee)}</dd>
              </div>
              <div className={styles.line}>
                <dt>Envío</dt>
                <dd>{formatMoney(summary.shippingFee)}</dd>
              </div>
              <div className={`${styles.line} ${styles.totalLine}`}>
                <dt>Total</dt>
                <dd>{total}</dd>
              </div>
            </dl>
            <div className={styles.details}>
              <p>
                <span className={styles.muted}>Tarjeta: </span>
                {brand ? `${CARD_BRAND_LABEL[brand]} ` : ''}
                {maskCardNumber(card.number)}
              </p>
              <p>
                <span className={styles.muted}>Entrega: </span>
                {`${delivery.address}, ${delivery.city}, ${delivery.department}`}
              </p>
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primary}
                onClick={() => dispatch(setCheckoutStep('confirm'))}
              >
                Pagar {total}
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => dispatch(setCheckoutStep('form'))}
              >
                Editar datos
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
