import { useEffect, useRef } from 'react';
import { CARD_BRAND_LABEL, maskCardNumber } from '@domain/payment';
import {
  APPROVED_REDIRECT_MS,
  MAX_NOT_FOUND_POLLS,
  POLL_INTERVAL_MS,
  POLL_LIMIT_MS,
  type Transaction,
} from '@domain/transaction';
import { formatMoney } from '../format-money';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  clearSelection,
  paymentNotCreated,
  type PaymentPhase,
  pollingStarted,
  pollingTimedOut,
  pollTransaction,
  retrySameTransaction,
  retryWithNewTransaction,
  selectPayment,
  selectTransactionId,
} from '../state/checkout.slice';
import styles from './PaymentResult.module.css';

const REJECTED_MESSAGES: Record<string, string> = {
  INSUFFICIENT_STOCK: 'Ya no quedan unidades de este producto.',
  NOT_FOUND: 'Este producto ya no está disponible.',
  CARD_EXPIRED: 'La tarjeta está vencida.',
  INVALID_CARD_NUMBER: 'Número de tarjeta inválido.',
  UNSUPPORTED_CARD_BRAND: 'Solo aceptamos VISA o MasterCard.',
  INVALID_LEGAL_ID: 'Número de identificación inválido.',
  TOO_MANY_REQUESTS: 'Hay demasiadas solicitudes. Espera un minuto.',
};
const DEFAULT_REJECTED_MESSAGE = 'Revisa los datos e inténtalo de nuevo.';

type View = {
  title: string;
  message: string;
  /** Main action. "Volver al catálogo" is added to every view except while processing. */
  action?: 'retry-new' | 'retry-same' | 'edit' | 'poll';
  processing?: boolean;
  redirects?: boolean;
};

const ACTION_LABEL: Record<NonNullable<View['action']>, string> = {
  'retry-new': 'Intentar de nuevo',
  'retry-same': 'Intentar de nuevo',
  edit: 'Editar datos',
  poll: 'Consultar de nuevo',
};

const PROCESSING: View = {
  title: 'Procesando tu pago…',
  message: 'Esto puede tardar unos segundos. No cierres esta página.',
  processing: true,
};

function finalView({ status, statusMessage, deliveryStatus }: Transaction): View {
  if (status === 'APPROVED') {
    return deliveryStatus === 'CANCELLED'
      ? {
          title: 'Pago aprobado, pero sin unidades disponibles',
          message: 'Guarda la referencia para gestionar el reembolso.',
        }
      : {
          title: '¡Pago aprobado!',
          message: 'Tu pedido está en preparación. Te llevaremos al catálogo en unos segundos.',
          redirects: true,
        };
  }
  if (status === 'ERROR') {
    // statusMessage is an internal code here: it is not shown.
    return {
      title: 'No pudimos procesar el pago',
      message: 'Ocurrió un problema y el cobro no se completó. Puedes intentarlo de nuevo.',
      action: 'retry-new',
    };
  }
  return {
    title: 'Pago rechazado',
    message: statusMessage
      ? `Motivo: ${statusMessage}`
      : 'Tu banco no aprobó el pago. Prueba con otra tarjeta.',
    action: 'retry-new',
  };
}

function viewOf(
  phase: PaymentPhase,
  transaction: Transaction | null,
  errorCode: string | undefined,
): View {
  switch (phase) {
    case 'final':
      return transaction ? finalView(transaction) : PROCESSING;
    case 'slow':
      return {
        title: 'Tu pago sigue en proceso',
        message: 'Todavía no tenemos la respuesta del banco. Puedes consultarlo de nuevo.',
        action: 'poll',
      };
    case 'rejected':
      return {
        title: 'No pudimos iniciar el pago',
        message: REJECTED_MESSAGES[errorCode ?? ''] ?? DEFAULT_REJECTED_MESSAGE,
        action: 'edit',
      };
    case 'not-created':
      return {
        title: 'El pago no llegó a iniciarse',
        message: 'No recibimos tu solicitud, así que no se hizo ningún cobro.',
        action: 'retry-same',
      };
    default:
      return PROCESSING;
  }
}

/**
 * Backdrop of the step "payment": progress, polling and result. Esc and a click on the backdrop
 * do nothing on purpose, so the buyer never loses track of a charge by accident.
 */
export function PaymentResult() {
  const dispatch = useAppDispatch();
  const transactionId = useAppSelector(selectTransactionId);
  const { phase, transaction, error } = useAppSelector(selectPayment);
  const panelRef = useRef<HTMLDivElement>(null);

  const view = viewOf(phase, transaction, error?.code);

  useEffect(() => {
    panelRef.current?.focus();
  }, [view.title]);

  // After a reload the payment slice is empty but the id was persisted: resume the polling.
  useEffect(() => {
    if (phase === 'idle' && transactionId) dispatch(pollingStarted(transactionId));
  }, [dispatch, phase, transactionId]);

  useEffect(() => {
    if (phase !== 'polling' || !transactionId) return;
    let active = true;
    let notFoundInARow = 0;
    let nextPoll: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      const found = await dispatch(pollTransaction(transactionId));
      if (!active) return;
      notFoundInARow = found === 'not-found' ? notFoundInARow + 1 : 0;
      if (notFoundInARow >= MAX_NOT_FOUND_POLLS) {
        dispatch(paymentNotCreated(transactionId));
        return;
      }
      nextPoll = setTimeout(poll, POLL_INTERVAL_MS);
    };

    void poll();
    const limit = setTimeout(() => dispatch(pollingTimedOut(transactionId)), POLL_LIMIT_MS);
    return () => {
      active = false;
      clearTimeout(nextPoll);
      clearTimeout(limit);
    };
  }, [dispatch, phase, transactionId]);

  useEffect(() => {
    if (!view.redirects) return;
    const timer = setTimeout(() => dispatch(clearSelection()), APPROVED_REDIRECT_MS);
    return () => clearTimeout(timer);
  }, [dispatch, view.redirects]);

  const runAction = () => {
    if (view.action === 'retry-same') dispatch(retrySameTransaction());
    else if (view.action === 'poll') {
      if (transactionId) dispatch(pollingStarted(transactionId));
    } else dispatch(retryWithNewTransaction());
  };

  return (
    <div className={styles.backdrop} data-testid="payment-result-backdrop">
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-result-title"
        aria-busy={Boolean(view.processing)}
        tabIndex={-1}
      >
        <h2 id="payment-result-title" className={styles.title}>
          {view.title}
        </h2>
        {view.processing && <span className={styles.spinner} aria-hidden="true" />}
        <p role="status">{view.message}</p>
        {transaction && (
          <dl className={styles.lines}>
            <div className={styles.line}>
              <dt>Referencia</dt>
              <dd>{transaction.reference}</dd>
            </div>
            <div className={styles.line}>
              <dt>Total</dt>
              <dd>{formatMoney(transaction.total)}</dd>
            </div>
            <div className={styles.line}>
              <dt>Tarjeta</dt>
              <dd>
                {`${CARD_BRAND_LABEL[transaction.cardBrand]} ${maskCardNumber(transaction.cardLastFour)}`}
              </dd>
            </div>
          </dl>
        )}
        {!view.processing && (
          <div className={styles.actions}>
            {view.action && (
              <button type="button" className={styles.primary} onClick={runAction}>
                {ACTION_LABEL[view.action]}
              </button>
            )}
            <button
              type="button"
              className={view.action ? styles.secondary : styles.primary}
              onClick={() => dispatch(clearSelection())}
            >
              Volver al catálogo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
