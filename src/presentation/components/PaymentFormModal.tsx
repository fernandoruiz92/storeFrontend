import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  CARD_BRAND_LABEL,
  CARD_FIELDS,
  CARD_NUMBER_LENGTH,
  type CardBrand,
  type CardForm,
  CVC_LENGTH,
  DELIVERY_FIELDS,
  type DeliveryForm,
  detectCardBrand,
  LEGAL_ID_LABEL,
  LEGAL_ID_TYPES,
  type LegalIdType,
  MAX_EMAIL_LENGTH,
  sanitizeLegalId,
  validateCard,
  validateDelivery,
} from '@domain/payment';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  selectCard,
  selectDelivery,
  setCheckoutStep,
  updateCard,
  updateDelivery,
} from '../state/checkout.slice';
import styles from './PaymentFormModal.module.css';

type FieldName = keyof CardForm | keyof DeliveryForm;

/** Order of the fields on screen: the first invalid one gets the focus on submit. */
const FIELD_ORDER: FieldName[] = [...CARD_FIELDS, ...DELIVERY_FIELDS];

const fieldId = (field: FieldName) => `payment-${field}`;
const errorId = (field: FieldName) => `payment-${field}-error`;

const onlyDigits = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max);

/** "4242424242424242" → "4242 4242 4242 4242". */
const formatCardNumber = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, '$1 ');

/** Inserts the "/" after the month while typing forward; deleting it removes it. */
function formatExpiry(raw: string, previous: string): string {
  const digits = onlyDigits(raw, 4);
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length === 2 && raw.length > previous.length) return `${digits}/`;
  return digits;
}

export function CardBrandLogo({ brand }: { brand: CardBrand | null }) {
  if (brand === 'VISA') {
    return (
      <svg
        className={styles.brandLogo}
        role="img"
        aria-label={CARD_BRAND_LABEL.VISA}
        viewBox="0 0 48 32"
        width="48"
        height="32"
      >
        <rect width="48" height="32" rx="4" fill="#1a1f71" />
        <text
          x="24"
          y="21"
          textAnchor="middle"
          fill="#ffffff"
          fontFamily="Arial, sans-serif"
          fontSize="13"
          fontStyle="italic"
          fontWeight="700"
        >
          VISA
        </text>
      </svg>
    );
  }
  if (brand === 'MASTERCARD') {
    return (
      <svg
        className={styles.brandLogo}
        role="img"
        aria-label={CARD_BRAND_LABEL.MASTERCARD}
        viewBox="0 0 48 32"
        width="48"
        height="32"
      >
        <rect width="48" height="32" rx="4" fill="#252525" />
        <circle cx="19" cy="16" r="9" fill="#eb001b" />
        <circle cx="29" cy="16" r="9" fill="#f79e1b" fillOpacity="0.9" />
      </svg>
    );
  }
  return null;
}

type FieldProps = {
  name: FieldName;
  label: string;
  error: string | undefined;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
  adornment?: ReactNode;
};

function Field({ name, label, error, children, adornment }: FieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={fieldId(name)}>
        {label}
      </label>
      <div className={styles.control}>
        {children({
          id: fieldId(name),
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? errorId(name) : undefined,
        })}
        {adornment}
      </div>
      {error && (
        <p id={errorId(name)} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Single form with the card and delivery sections. Every change goes to the store (card in the
 * in-memory payment slice, delivery in the persisted checkout slice). Touched fields live here.
 */
export function PaymentFormModal() {
  const dispatch = useAppDispatch();
  const card = useAppSelector(selectCard);
  const delivery = useAppSelector(selectDelivery);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const firstFieldRef = useRef<HTMLInputElement>(null);

  const errors: Partial<Record<FieldName, string>> = {
    ...validateCard(card, new Date()),
    ...validateDelivery(delivery),
  };
  const visibleError = (field: FieldName) => (touched[field] ? errors[field] : undefined);
  const touch = (field: FieldName) => () => setTouched((prev) => ({ ...prev, [field]: true }));

  const close = () => dispatch(setCheckoutStep('idle'));

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dispatch(setCheckoutStep('idle'));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(Object.fromEntries(FIELD_ORDER.map((field) => [field, true])));
    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid))?.focus();
      return;
    }
    dispatch(setCheckoutStep('summary'));
  };

  const onCard =
    (field: keyof CardForm, transform: (value: string) => string = (value) => value) =>
    (event: ChangeEvent<HTMLInputElement>) =>
      dispatch(updateCard({ [field]: transform(event.target.value) }));

  // Each type has its own format, so changing it clears the number.
  const onLegalIdType = (event: ChangeEvent<HTMLSelectElement>) =>
    dispatch(updateCard({ legalIdType: event.target.value as LegalIdType | '', legalId: '' }));

  const onDelivery = (field: keyof DeliveryForm) => (event: ChangeEvent<HTMLInputElement>) =>
    dispatch(updateDelivery({ [field]: event.target.value }));

  const deliveryInput = (
    field: keyof DeliveryForm,
    label: string,
    autoComplete: string,
    type = 'text',
    inputMode?: 'email' | 'tel',
  ) => (
    <Field name={field} label={label} error={visibleError(field)}>
      {(aria) => (
        <input
          {...aria}
          className={styles.input}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          maxLength={field === 'email' ? MAX_EMAIL_LENGTH : undefined}
          value={delivery[field]}
          onChange={onDelivery(field)}
          onBlur={touch(field)}
        />
      )}
    </Field>
  );

  return (
    <div className={styles.overlay}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-form-title"
      >
        <header className={styles.header}>
          <h2 id="payment-form-title" className={styles.title}>
            Datos de pago
          </h2>
          <button type="button" className={styles.close} aria-label="Cerrar" onClick={close}>
            ×
          </button>
        </header>
        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          <fieldset className={styles.section}>
            <legend className={styles.legend}>Tarjeta</legend>
            <Field
              name="number"
              label="Número de tarjeta"
              error={visibleError('number')}
              adornment={<CardBrandLogo brand={detectCardBrand(card.number)} />}
            >
              {(aria) => (
                <input
                  {...aria}
                  ref={firstFieldRef}
                  className={styles.input}
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
                  maxLength={CARD_NUMBER_LENGTH + 3}
                  value={formatCardNumber(card.number)}
                  onChange={onCard('number', (value) => onlyDigits(value, CARD_NUMBER_LENGTH))}
                  onBlur={touch('number')}
                />
              )}
            </Field>
            <Field name="holder" label="Titular" error={visibleError('holder')}>
              {(aria) => (
                <input
                  {...aria}
                  className={styles.input}
                  type="text"
                  autoComplete="cc-name"
                  value={card.holder}
                  onChange={onCard('holder')}
                  onBlur={touch('holder')}
                />
              )}
            </Field>
            <Field
              name="legalIdType"
              label="Tipo de identificación"
              error={visibleError('legalIdType')}
            >
              {(aria) => (
                <select
                  {...aria}
                  className={styles.input}
                  value={card.legalIdType}
                  onChange={onLegalIdType}
                  onBlur={touch('legalIdType')}
                >
                  <option value="" disabled>
                    Elige una opción
                  </option>
                  {LEGAL_ID_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {LEGAL_ID_LABEL[type]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field name="legalId" label="Número de identificación" error={visibleError('legalId')}>
              {(aria) => (
                <input
                  {...aria}
                  className={styles.input}
                  type="text"
                  inputMode={card.legalIdType === 'PP' ? 'text' : 'numeric'}
                  autoComplete="off"
                  value={card.legalId}
                  onChange={onCard('legalId', (value) => sanitizeLegalId(card.legalIdType, value))}
                  onBlur={touch('legalId')}
                />
              )}
            </Field>
            <div className={styles.row}>
              <Field name="expiry" label="Vencimiento (MM/AA)" error={visibleError('expiry')}>
                {(aria) => (
                  <input
                    {...aria}
                    className={styles.input}
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/AA"
                    maxLength={5}
                    value={card.expiry}
                    onChange={onCard('expiry', (value) => formatExpiry(value, card.expiry))}
                    onBlur={touch('expiry')}
                  />
                )}
              </Field>
              <Field name="cvc" label="CVC" error={visibleError('cvc')}>
                {(aria) => (
                  <input
                    {...aria}
                    className={styles.input}
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    maxLength={CVC_LENGTH}
                    value={card.cvc}
                    onChange={onCard('cvc', (value) => onlyDigits(value, CVC_LENGTH))}
                    onBlur={touch('cvc')}
                  />
                )}
              </Field>
            </div>
          </fieldset>

          <fieldset className={styles.section}>
            <legend className={styles.legend}>Entrega</legend>
            {deliveryInput('fullName', 'Nombre completo', 'name')}
            {deliveryInput('email', 'Email', 'email', 'email', 'email')}
            {deliveryInput('phone', 'Teléfono celular', 'tel', 'tel', 'tel')}
            {deliveryInput('address', 'Dirección', 'street-address')}
            <div className={styles.row}>
              {deliveryInput('city', 'Ciudad', 'address-level2')}
              {deliveryInput('department', 'Departamento', 'address-level1')}
            </div>
          </fieldset>

          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={close}>
              Cancelar
            </button>
            <button type="submit" className={styles.primary}>
              Ver resumen
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
