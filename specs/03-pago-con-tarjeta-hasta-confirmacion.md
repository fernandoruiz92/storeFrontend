# SPEC 03 — Formulario de pago con tarjeta, resumen en backdrop y paso de confirmación

> **Status:** Aprobado
> **Depends on:** SPEC 01, SPEC 02
> **Date:** 2026-12-16
> **Objective:** Convertir `/checkout` en el flujo de pago con tarjeta: botón "Pagar con tarjeta de crédito", modal con datos de tarjeta y de entrega validados, resumen en backdrop con tarifas y paso final con el botón "Confirmar pago", sin llamar todavía a la pasarela.

## Por qué existe esta spec

Hoy `/checkout` es un placeholder que solo muestra el producto elegido.
El flujo de la prueba pide capturar tarjeta y entrega, mostrar un resumen con tarifas y llegar a la confirmación del pago.
La integración con la pasarela (tokenización y transacción) y la pantalla de resultado necesitan el backend y van en otra spec.
Esta spec deja el flujo de UI completo y validado hasta el botón "Confirmar pago". Así la siguiente spec solo tiene que conectar ese botón.

Los datos de tarjeta son sensibles. Por eso esta spec decide desde ya que nunca se escriben en `localStorage`.

## Scope

**In:**

- Dominio de pago en `src/domain/payment.ts`:
  - Tipos de formulario de tarjeta y de entrega, y marca de tarjeta.
  - Detección de marca, algoritmo de Luhn, validación de tarjeta y validación de entrega.
  - Tarifas fijas y cálculo del resumen.
  - Enmascarado del número de tarjeta.
- Tarjeta: solo VISA y MasterCard, 16 dígitos con Luhn, titular, vencimiento MM/AA no vencido y CVC de 3 dígitos.
- Formato del número con un espacio cada 4 dígitos y logo de la marca detectada (VISA o MasterCard) junto al campo.
- Entrega: nombre completo, email, teléfono colombiano, dirección, ciudad, departamento y notas opcionales.
- Tarifas fijas en pesos: `BASE_FEE` = 3.000 COP y `SHIPPING_FEE` = 8.000 COP. Siempre 1 unidad del producto.
- Slice `checkout` ampliado con el borrador de entrega y el paso del flujo. Se persiste.
- Nuevo slice `payment` con el borrador de tarjeta. Vive solo en memoria y nunca se persiste.
- Persistencia en `store:v3`, versión 3.
- `CheckoutPage`: producto elegido y botón "Pagar con tarjeta de crédito". Ese botón se deshabilita si `stock === 0`.
- `PaymentFormModal`: un solo formulario con las secciones "Tarjeta" y "Entrega", y los botones "Cancelar" y "Ver resumen".
- Errores de validación al salir de cada campo (blur) y de todos los campos al pulsar "Ver resumen".
- `PaymentSummary`: backdrop con el valor del producto, la tarifa base, la tarifa de envío, el total, la tarjeta enmascarada y la dirección. Tiene los botones "Pagar" y "Editar datos".
- Paso de confirmación dentro del mismo backdrop: total, botón "Confirmar pago" deshabilitado, aviso de que la pasarela llegará en la siguiente versión y botón "Volver".
- Salir del modal o del resumen conserva lo escrito.
- Tras refrescar en el resumen o en la confirmación, se vuelve al modal con la entrega precargada y la tarjeta vacía.
- Diseño mobile-first: modal y backdrop usables a 375 px sin scroll horizontal.
- Tests de dominio, slices, persistencia, componentes y página. `README.md` actualizado con las tarjetas ficticias de prueba.

**Out of scope (for future specs):**

- Tokenización de la tarjeta y llamadas a la pasarela o al backend de pagos.
- Acción real del botón "Confirmar pago" y pantalla de resultado (aprobado o rechazado).
- Actualización de stock tras el pago y revalidación de precio o stock del producto elegido.
- Endpoint de tarifas en el backend y tarifa de envío según la ciudad.
- Selector de cantidad.
- Otras marcas de tarjeta (American Express, Diners, etc.) y CVC de 4 dígitos.
- Lista cerrada de departamentos y ciudades de Colombia.
- Trampa de foco completa en el modal y en el backdrop.
- Cifrado de datos en `localStorage` (no hace falta: la tarjeta no se persiste).
- Cambios en el backend.

## Data model

Dominio:

```ts
// src/domain/payment.ts
type CardBrand = 'VISA' | 'MASTERCARD';

type CardForm = {
  number: string;     // solo dígitos, sin espacios, máx. 16
  holder: string;
  expiry: string;     // "MM/AA"
  cvc: string;        // 3 dígitos
};

type DeliveryForm = {
  fullName: string;
  email: string;
  phone: string;      // 10 dígitos, empieza por 3
  address: string;
  city: string;
  department: string;
  notes: string;      // opcional, puede ser ''
};

type FieldErrors<F> = Partial<Record<keyof F, string>>; // mensaje en español por campo

const BASE_FEE: Money = { amount: 3000, currency: 'COP' };
const SHIPPING_FEE: Money = { amount: 8000, currency: 'COP' };

type PaymentSummary = {
  productAmount: Money;   // precio del producto × 1
  baseFee: Money;
  shippingFee: Money;
  total: Money;
};

detectCardBrand(number: string): CardBrand | null;
isLuhnValid(number: string): boolean;
validateCard(card: CardForm, now: Date): FieldErrors<CardForm>;      // {} si es válida
validateDelivery(delivery: DeliveryForm): FieldErrors<DeliveryForm>; // {} si es válida
calculatePaymentSummary(product: Product): PaymentSummary;
maskCardNumber(number: string): string;   // "•••• 4242"
```

Reglas de validación:

| Campo | Regla | Mensaje de error |
| --- | --- | --- |
| `number` | 16 dígitos, Luhn válido y marca VISA o MasterCard | "Número de tarjeta inválido" o "Solo aceptamos VISA o MasterCard" |
| `holder` | 2–60 caracteres, solo letras (con tildes y ñ) y espacios | "Escribe el nombre como aparece en la tarjeta" |
| `expiry` | `MM/AA`, mes 01–12, no anterior al mes actual | "Fecha inválida" o "La tarjeta está vencida" |
| `cvc` | exactamente 3 dígitos | "CVC inválido" |
| `fullName` | 3–80 caracteres tras `trim` | "Escribe tu nombre completo" |
| `email` | formato `algo@dominio.tld` | "Email inválido" |
| `phone` | `^3\d{9}$` | "Teléfono celular de 10 dígitos" |
| `address` | 5–120 caracteres tras `trim` | "Escribe la dirección de entrega" |
| `city` | 2–60 caracteres tras `trim` | "Escribe la ciudad" |
| `department` | 2–60 caracteres tras `trim` | "Escribe el departamento" |
| `notes` | opcional, máx. 200 caracteres | "Máximo 200 caracteres" |

Detección de marca:

- `VISA`: empieza por `4`.
- `MASTERCARD`: empieza por `51`–`55` o por `2221`–`2720`.
- Cualquier otro prefijo: `null`.

Estado Redux:

```ts
type CheckoutStep = 'idle' | 'form' | 'summary' | 'confirm';

type RootState = {
  product: { /* sin cambios */ };
  checkout: {                       // persistido
    selectedProduct: Product | null;
    delivery: DeliveryForm;         // borrador, puede estar incompleto
    step: CheckoutStep;
  };
  payment: {                        // NO persistido, solo memoria
    card: CardForm;                 // borrador, puede estar incompleto
  };
};

// checkout: selectProduct(product) -> step = 'idle' (conserva delivery)
//           updateDelivery(Partial<DeliveryForm>), setCheckoutStep(step), clearSelection()
// payment:  updateCard(Partial<CardForm>), clearCard()
//           clearCard también se ejecuta con selectProduct (extraReducers)
// selectores: selectSelectedProduct, selectDelivery, selectCheckoutStep, selectCard
```

Persistencia:

- Clave `store:v3`, versión `3`, lista blanca `['checkout']`.
- `isCheckoutState` valida `selectedProduct`, que `delivery` tenga los 7 campos de tipo string y que `step` sea uno de los 4 valores.
- `payment` no está en la lista blanca: número, titular, vencimiento y CVC nunca llegan a `localStorage`.
- La clave `store:v2` deja de leerse y no se borra.

Tarjetas ficticias para pruebas (formato real, pasan Luhn):

| Marca | Número |
| --- | --- |
| VISA | `4242 4242 4242 4242` |
| MasterCard | `5555 5555 5555 4444` |
| MasterCard (serie 2) | `2223 0031 2200 3222` |
| Inválida (Luhn) | `4242 4242 4242 4241` |
| Marca no aceptada | `3782 822463 10005` (American Express) |

Archivos que aparecen o cambian:

```
src/
├── domain/
│   └── payment.ts                          // NUEVO
├── infrastructure/
│   ├── persistence.middleware.ts           // store:v3, versión 3
│   └── store.ts                            // + reducer payment
├── presentation/
│   ├── state/checkout.slice.ts             // checkout ampliado + slice payment
│   ├── components/
│   │   ├── PaymentFormModal.tsx            // NUEVO: modal, formulario y CardBrandLogo
│   │   ├── PaymentFormModal.module.css     // NUEVO
│   │   ├── PaymentSummary.tsx              // NUEVO: backdrop con resumen y confirmación
│   │   └── PaymentSummary.module.css       // NUEVO
│   └── pages/CheckoutPage.tsx / .module.css
└── test/
    ├── fixtures.ts                         // + CardForm y DeliveryForm válidos
    ├── domain/payment.test.ts              // NUEVO
    ├── infrastructure/…                    // persistencia y store
    └── presentation/…                      // slices, componentes y página
README.md
```

## Implementation plan

1. **Dominio de pago.** Crear `src/domain/payment.ts` con los tipos, `BASE_FEE`, `SHIPPING_FEE`, `detectCardBrand`, `isLuhnValid`, `validateCard`, `validateDelivery`, `calculatePaymentSummary` y `maskCardNumber`. `validateCard` recibe `now` para que los tests no dependan de la fecha real. Añadir a `fixtures.ts` un `CardForm` y un `DeliveryForm` válidos. Tests en `src/test/domain/payment.test.ts`: cada tarjeta ficticia de la tabla, los prefijos límite de MasterCard (`2220`, `2221`, `2720`, `2721`, `50`, `51`, `55`, `56`), vencimiento en el mes actual (válido) y en el mes anterior (vencida), y cada regla de entrega. Verificar: `npm test` pasa.
2. **Slices y persistencia.** En `checkout.slice.ts`, ampliar `CheckoutState` con `delivery` y `step`, y añadir `updateDelivery`, `setCheckoutStep` y sus selectores. `selectProduct` pone `step = 'idle'`. Añadir en el mismo archivo el slice `payment` con `updateCard`, `clearCard` y `selectCard`. Su `extraReducers` vacía la tarjeta con `selectProduct`. Ampliar `isCheckoutState`. En `store.ts`, registrar `payment` sin añadirlo a `PERSISTED_SLICES`. En `persistence.middleware.ts`, pasar a `store:v3` y versión 3. Tests: el guardado en `store:v3` no contiene ningún campo de `payment`, rehidratación válida e inválida de `delivery` y `step`, y `store:v2` ignorado. Verificar: `npm test` pasa.
3. **Página de checkout.** `CheckoutPage` muestra la imagen, el nombre y el precio del producto, y el botón "Pagar con tarjeta de crédito". Ese botón despacha `setCheckoutStep('form')` y está deshabilitado si `stock === 0`. Se mantienen la redirección a `/` sin producto y el enlace "Volver al catálogo". Si `step` es `summary` o `confirm` y `validateCard(card, new Date())` tiene errores, la página despacha `setCheckoutStep('form')`. Ese es el caso tras un refresco. Tests de página.
4. **Modal del formulario.** `PaymentFormModal.tsx`, renderizado por `CheckoutPage` cuando `step === 'form'`:
   - Contenedor `role="dialog"`, `aria-modal="true"`, `aria-labelledby` al título "Datos de pago". El foco va al primer campo al abrir y vuelve al botón "Pagar con tarjeta de crédito" al cerrar. `Esc`, la X y "Cancelar" ponen `step = 'idle'` y conservan los borradores.
   - Sección "Tarjeta": número (`inputMode="numeric"`, `autoComplete="cc-number"`, mostrado como `4242 4242 4242 4242`, máx. 16 dígitos), titular (`cc-name`), vencimiento (`cc-exp`, inserta la `/` tras el mes) y CVC (`cc-csc`, `type="password"`, máx. 3 dígitos).
   - `CardBrandLogo` en el mismo archivo: SVG inline de VISA o MasterCard según `detectCardBrand`, con `aria-label` con el nombre de la marca. Sin marca no se muestra nada.
   - Sección "Entrega" con los 7 campos y sus `autoComplete` (`name`, `email`, `tel`, `street-address`, `address-level2`, `address-level1`). Las notas van en un `textarea` con `maxLength={200}`.
   - Cada cambio despacha `updateCard` o `updateDelivery`. Los campos tocados y los errores viven en estado local del componente.
   - Errores: al hacer blur se valida ese campo. Al pulsar "Ver resumen" se marcan todos los campos. Si hay errores, el foco va al primer campo inválido. Si no hay errores, se despacha `setCheckoutStep('summary')`. Cada error se asocia al campo con `aria-describedby` y el campo lleva `aria-invalid`.

   Estilos en `PaymentFormModal.module.css`: pantalla completa a 375 px y tarjeta centrada de 480 px máx. desde 600 px. Tests: formato del número, logo VISA y MasterCard, errores al hacer blur, errores al enviar, envío válido que pasa a `summary`, y cerrar y reabrir conservando lo escrito.
5. **Resumen en backdrop y confirmación.** `PaymentSummary.tsx`, renderizado cuando `step` es `summary` o `confirm`:
   - Capa con fondo oscurecido y panel. En móvil el panel es una hoja anclada abajo; desde 600 px va centrado.
   - El panel tiene `role="dialog"` y `aria-modal="true"`.
   - En `summary` muestra:
     - el producto con su valor,
     - "Tarifa base",
     - "Envío",
     - el "Total" (todo con `formatMoney`),
     - la tarjeta como `VISA •••• 4242` y la dirección de entrega,
     - el botón "Pagar {total}", que pasa a `confirm`,
     - el botón "Editar datos". Ese botón, `Esc` y un clic en el fondo vuelven a `form` con los datos intactos.
   - En `confirm` muestra el título "Confirma tu pago", el total, el botón "Confirmar pago" deshabilitado, el texto "La conexión con la pasarela de pagos llegará en la siguiente versión." y el botón "Volver", que regresa a `summary`.

   Estilos en `PaymentSummary.module.css`. Tests: importes (p. ej. producto 89.900 da total 100.900), tarjeta enmascarada, "Pagar" pasa a confirmación, "Confirmar pago" deshabilitado, "Volver", "Editar datos", `Esc` y clic en el fondo.
6. **Documentación y verificación final.** Actualizar `README.md`:
   - flujo de checkout y pasos,
   - reglas de validación,
   - tarifas,
   - tarjetas ficticias de prueba,
   - persistencia `store:v3` (sin datos de tarjeta),
   - nuevos archivos en la estructura,
   - cobertura.

   Verificar: `npm run lint`, `npm run build` y `npm run test:cov` pasan.

## Acceptance criteria

- [ ] En `/checkout` se ven la imagen, el nombre y el precio del producto elegido, y el botón "Pagar con tarjeta de crédito".
- [ ] Con un producto de `stock: 0`, el botón "Pagar con tarjeta de crédito" está deshabilitado.
- [ ] `/checkout` sin producto elegido redirige a `/`.
- [ ] Pulsar "Pagar con tarjeta de crédito" abre un diálogo "Datos de pago" con las secciones "Tarjeta" y "Entrega", y el foco en el campo del número.
- [ ] Escribir `4242424242424242` muestra `4242 4242 4242 4242` y el logo de VISA.
- [ ] Escribir `5555555555554444` o `2223003122003222` muestra el logo de MasterCard.
- [ ] El campo del número no admite letras ni más de 16 dígitos.
- [ ] `4242 4242 4242 4241` muestra "Número de tarjeta inválido" al salir del campo.
- [ ] Un número de American Express muestra "Solo aceptamos VISA o MasterCard".
- [ ] Un vencimiento del mes anterior al actual muestra "La tarjeta está vencida"; el mes actual es válido.
- [ ] Un CVC de 2 dígitos muestra "CVC inválido".
- [ ] Un teléfono `1234567890` muestra "Teléfono celular de 10 dígitos"; `3001234567` es válido.
- [ ] Un campo con error tiene `aria-invalid="true"` y su mensaje está enlazado con `aria-describedby`.
- [ ] Pulsar "Ver resumen" con el formulario vacío muestra el error de cada campo obligatorio y no abre el resumen; las notas vacías no dan error.
- [ ] Pulsar "Ver resumen" con datos válidos cierra el modal y abre el backdrop del resumen.
- [ ] Para un producto de 89.900 COP, el resumen muestra producto 89.900, tarifa base 3.000, envío 8.000 y total 100.900, formateados en COP.
- [ ] El resumen muestra la tarjeta como `VISA •••• 4242` y la dirección de entrega; nunca muestra el número completo ni el CVC.
- [ ] "Editar datos", `Esc` o un clic en el fondo del backdrop vuelven al modal con todos los datos escritos.
- [ ] Cerrar el modal con "Cancelar", la X o `Esc` y volver a abrirlo conserva todos los datos escritos.
- [ ] Pulsar "Pagar" muestra "Confirma tu pago" con el total y el botón "Confirmar pago" deshabilitado.
- [ ] "Volver" en la confirmación regresa al resumen.
- [ ] Ningún valor guardado en `localStorage['store:v3']` contiene el número, el titular, el vencimiento ni el CVC de la tarjeta.
- [ ] Recargar con el modal abierto lo reabre con la entrega precargada y la tarjeta vacía.
- [ ] Recargar en el resumen o en la confirmación abre el modal con la entrega precargada y la tarjeta vacía.
- [ ] Elegir otro producto en el catálogo vacía la tarjeta, conserva la entrega y deja `/checkout` con el modal cerrado.
- [ ] Un `store:v3` con `delivery` o `step` corruptos no rompe la app: arranca con el estado inicial.
- [ ] A 375 px de ancho, el modal y el backdrop se ven sin scroll horizontal y todos los botones son visibles.
- [ ] Ningún archivo de `src/domain` importa `react`, `@reduxjs/toolkit`, `react-redux` ni `axios`.
- [ ] `npm run lint`, `npm run build` y `npm run test:cov` (≥ 80 % global) pasan.
- [ ] `README.md` documenta el flujo, las reglas de validación, las tarifas, las tarjetas ficticias y `store:v3`.

## Decisions

- **Sí:** el botón "Pagar con tarjeta de crédito" vive en `/checkout`. La tarjeta de producto sigue llevando ahí. La URL sobrevive al refresco y el catálogo no cambia.
- **No:** abrir el modal directamente sobre el catálogo. Dejaría `/checkout` sin uso y mezclaría el catálogo con el pago.
- **Sí:** tarifas como constantes en `src/domain/payment.ts` (3.000 y 8.000 COP). El backend no tiene endpoint de tarifas. Cuando lo tenga, se cambian por un puerto.
- **No:** tarifas por variables de entorno, ni envío según la ciudad. Lo primero no aporta nada hoy y lo segundo agranda la spec.
- **Sí:** siempre 1 unidad. **No:** selector de cantidad.
- **Sí:** solo VISA y MasterCard, 16 dígitos con Luhn y CVC de 3 dígitos. Es lo que pide la prueba y simplifica formato y validación.
- **No:** aceptar cualquier marca que pase Luhn.
- **Sí:** validación como funciones puras en el dominio, con `now` inyectado. Son fáciles de testear y la spec de pasarela podrá reutilizarlas.
- **No:** caso de uso en `application` para validar. No hay ningún puerto que orquestar; llegará con la tokenización.
- **Sí:** un solo formulario con tarjeta y entrega en el modal, como pidió el usuario.
- **No:** modal en dos pasos.
- **Sí:** errores al hacer blur y al enviar. No molestan mientras se escribe y no dejan pasar nada.
- **Sí:** el borrador de tarjeta vive en un slice `payment` no persistido. Sobrevive a cerrar y reabrir el modal, y la spec de pasarela lo leerá desde un thunk.
- **No:** guardar la tarjeta (ni siquiera parcial) en `localStorage`. Son datos sensibles.
- **Sí:** se persisten la entrega y el paso en el slice `checkout`. Tras un refresco en el resumen o en la confirmación se vuelve al modal, porque falta la tarjeta.
- **Sí:** el slice `payment` va en `checkout.slice.ts`, según la preferencia de pocos archivos.
- **Sí:** `store:v3` sin migración desde `store:v2`. La forma de `checkout` cambia. Perder la selección anterior obliga, como mucho, a elegir el producto de nuevo.
- **Sí:** resumen y confirmación en el mismo componente `PaymentSummary` (backdrop), que cambia de contenido según el paso.
- **Sí:** "Confirmar pago" visible y deshabilitado, con un aviso. No queda un comportamiento a medias.
- **No:** simular un pago aprobado. La pantalla de resultado llega con la integración real.
- **Sí:** salir del modal o del resumen conserva los datos.
- **No:** reiniciar el formulario al cerrar.
- **Sí:** logos VISA y MasterCard como SVG inline en `PaymentFormModal.tsx`. No hacen falta recursos externos ni peticiones extra.
- **Sí:** diálogos con `role="dialog"` y `div`.
- **No:** `<dialog>` nativo. jsdom no implementa bien `showModal()`.
- **No:** trampa de foco completa en esta spec. Se cubren el foco inicial, la vuelta del foco al cerrar y `Esc`.

## Risks

| Risk | Mitigation |
| --- | --- |
| Datos de tarjeta filtrados a `localStorage` | `payment` fuera de la lista blanca. Un test comprueba que `store:v3` no contiene ningún campo de tarjeta. |
| Refresco en el resumen sin tarjeta en memoria | `CheckoutPage` detecta `summary`/`confirm` con tarjeta inválida y vuelve a `form`. |
| Tests frágiles por la fecha de vencimiento | `validateCard` recibe `now`. Los tests de componentes usan fake timers con una fecha fija. |
| La copia del producto tiene precio o stock desactualizados | Aceptado. La revalidación llega con la spec de pasarela. |
| Formulario largo en móvil | Modal a pantalla completa en 375 px con scroll vertical interno y botones al final. |
| Cobertura < 80 % por el código de formulario | Tests de dominio por regla y tests de componentes por cada error y transición de paso. |

## What is **not** in this spec

- Tokenización, llamada a la pasarela y acción real de "Confirmar pago".
- Pantalla de resultado y actualización de stock.
- Endpoint de tarifas y envío según la ciudad.
- Selector de cantidad.
- Marcas distintas de VISA y MasterCard.
- Lista cerrada de departamentos y ciudades.
- Trampa de foco completa.
- Cambios en el backend.

Cada uno de estos, cuando llegue, va en su propia spec.
