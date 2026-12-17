# SPEC 04 — Pago real con tarjeta: integración con `/transactions`, resultado y retorno al catálogo

> **Status:** aprobado
> **Depends on:** SPEC 02, SPEC 03 y, en `storeBackend`, SPEC 03 (`03-transaccion-pago-wompi`)
> **Date:** 2026-12-17
> **Objective:** Conectar "Confirmar pago" con `/api/v1/transactions` del backend, con la identificación del titular, para cobrar en Wompi sin riesgo de doble cobro, mostrar el resultado y volver al catálogo con el stock actualizado.

## Por qué existe esta spec

La SPEC 03 dejó el flujo de UI completo hasta un botón "Confirmar pago" deshabilitado.
El backend ya crea la transacción `PENDING`, cobra en Wompi, asigna la entrega y descuenta el stock.
Esta spec une las dos partes.

La revisión del módulo de transacciones encontró desajustes que hay que resolver para integrarlo:

| Hallazgo | Efecto | Solución |
| --- | --- | --- |
| Si Wompi no responde a tiempo al crear el cobro, la transacción se finaliza como `ERROR` | Un cobro real puede quedar registrado como fallido | Queda `PENDING` y se concilia por referencia |
| El `POST` encadena hasta 3 llamadas a Wompi de 10 s y axios corta a los 10 s | El frontend pierde el `id` de una compra que pudo cobrarse | `id` generado en el frontend y timeout de 45 s en el `POST` |
| Repetir el `POST` crea y cobra otra transacción | Doble cobro | `POST` idempotente por `id` |
| El titular admite 2–60 caracteres en el frontend y 5–100 en el backend | Un titular de 2 a 4 letras da 400 | El frontend pasa a 5–60 |
| `legalIdType` y `legalId` son opcionales en el backend y no se piden en el formulario | El cliente queda sin identificar | Obligatorios en ambos lados |
| El formulario tiene "Notas"; la API y la tabla `deliveries` no | Enviarlas da 400 | Se quita el campo |
| `HttpClient` solo tiene `get` y descarta el `code` del backend | No se distingue "sin stock" de "tarjeta vencida" | `post` y error con `code` |

Esta spec sustituye una decisión de la SPEC 03 del backend: "un fallo de Wompi en `POST` finaliza la transacción como `ERROR`".
Esa regla solo sigue vigente cuando se sabe que no hubo cobro.

## Scope

**In (`storeBackend`):**

- `POST /api/v1/transactions` recibe un `id` UUID obligatorio, que es el `id` de la transacción.
- `POST` idempotente: un `id` ya existente devuelve la transacción guardada, sin volver a cobrar.
- `customer.legalIdType` y `customer.legalId` obligatorios, con formato validado por tipo.
- Resultado desconocido al crear el cobro en Wompi: la transacción queda `PENDING`.
- `GET /api/v1/transactions/:id` concilia por referencia las transacciones `PENDING` sin `gatewayTransactionId`.
- Tests, Swagger y `README.md` del backend.

**In (`storeFrontend`):**

- Campos "Tipo de identificación" y "Número de identificación" del titular en la sección "Tarjeta".
- Titular de 5 a 60 caracteres. Se elimina el campo "Notas".
- `HttpClient.post`, repositorio HTTP de transacciones y dos casos de uso.
- "Confirmar pago" activo: crea la transacción y cobra.
- Sondeo cada 3 s durante un máximo de 60 s.
- Pantalla de resultado: aprobado, aprobado sin stock, rechazado, error, no creado y en proceso.
- Retorno al catálogo, en la misma página y búsqueda de origen, con el stock pedido de nuevo.
- Reanudación del sondeo tras recargar la página.
- Persistencia en `store:v4`, sin datos de tarjeta ni identificación.
- Tests y `README.md` del frontend.

**Out of scope (for future specs):**

- Página y endpoint de detalle de producto.
- Webhook de Wompi y job de conciliación.
- Reembolso o anulación en Wompi.
- Recalcular importes en el backend con el precio de la base de datos.
- Endpoint de tarifas y envío según la ciudad.
- Selector de cantidad y de cuotas.
- Notas de entrega, otras marcas de tarjeta y otros medios de pago.
- Historial de compras y envío de comprobantes.
- Cambios en las tablas de la base de datos.

La primera pantalla del flujo (producto, descripción, precio y unidades disponibles) ya la cubre el catálogo `/` de la SPEC 02.
La detección de marca y los logos de VISA y MasterCard ya los cubre la SPEC 03.

## Data model

### Contrato HTTP

`POST /api/v1/transactions`. Cambia respecto a la SPEC 03 del backend:

```json
{
  "id": "3f0c8a52-7d0e-4c55-9b1a-2f6f0a7f1c11",
  "productId": "6f1c2a4e-3b7d-4c1a-9f2e-8d5b6a7c9e01",
  "quantity": 1,
  "amounts": { "productAmount": 89900, "baseFee": 3000, "deliveryFee": 8000, "totalAmount": 100900 },
  "customer": {
    "fullName": "ANA PEREZ",
    "email": "ana@example.com",
    "phoneNumber": "3001234567",
    "legalIdType": "CC",
    "legalId": "1020304050"
  },
  "card": {
    "number": "4242424242424242",
    "cvc": "123",
    "expMonth": "12",
    "expYear": "30",
    "cardHolder": "ANA PEREZ",
    "installments": 1
  },
  "delivery": {
    "recipientName": "Luis Gómez",
    "phoneNumber": "3001234567",
    "addressLine1": "Calle 10 # 20-30",
    "city": "Bogotá",
    "region": "Cundinamarca",
    "country": "CO"
  }
}
```

Origen de cada dato del cuerpo:

| Campo | Origen en el frontend |
| --- | --- |
| `id` | UUID v4 generado al pulsar "Confirmar pago" |
| `quantity`, `card.installments` | siempre `1` |
| `amounts` | `calculatePaymentSummary(product)`; `deliveryFee` = `SHIPPING_FEE` |
| `customer.fullName`, `card.cardHolder` | titular de la tarjeta |
| `customer.legalIdType`, `customer.legalId` | identificación del titular |
| `customer.email`, `customer.phoneNumber` | email y teléfono de "Entrega" |
| `delivery.recipientName` | nombre completo de "Entrega" |
| `delivery.region` | departamento |
| `delivery.country` | siempre `CO` |

La respuesta de `POST` y de `GET /api/v1/transactions/:id` no cambia de forma.

Reglas de idempotencia del `POST`:

| Caso | Respuesta |
| --- | --- |
| `id` nuevo | Crea y cobra. `201` |
| `id` existente, con el mismo `productId` y `totalAmount` | `201` con la transacción guardada. No llama a Wompi |
| `id` existente, con otro `productId` o `totalAmount` | `409` `TRANSACTION_ID_CONFLICT` |

La comprobación del `id` va antes de validar tarjeta y stock.
Así, un reintento tras vender la última unidad no responde `INSUFFICIENT_STOCK`.

### Reglas de identificación

Las mismas en `storeFrontend/src/domain/payment.ts` y en `storeBackend/src/domain/models/customer.ts`:

| Tipo | Etiqueta | Formato de `legalId` |
| --- | --- | --- |
| `CC` | Cédula de ciudadanía | 6 a 10 dígitos |
| `CE` | Cédula de extranjería | 6 a 10 dígitos |
| `NIT` | NIT | 9 o 10 dígitos, sin guion |
| `PP` | Pasaporte | 5 a 20 letras o dígitos |

- Mensajes del frontend: "Elige el tipo de identificación" y "Número de identificación inválido".
- El backend responde `400` `INVALID_LEGAL_ID` si el formato no corresponde al tipo.

### Backend

```ts
// src/domain/ports/transaction-repository.port.ts
type CreatePendingTransactionInput = { id: string; /* resto sin cambios */ };
// created = false: el id ya existía (INSERT ... ON CONFLICT (id) DO NOTHING)
createPending(input): Promise<{ transaction: Transaction; created: boolean }>;

// src/domain/ports/payment-gateway.port.ts
findTransactionByReference(reference: string):
  Promise<Result<GatewayTransactionResult | null, ServiceUnavailableError>>; // null = no existe

// src/domain/models/transaction.ts
const GATEWAY_REJECTED = 'GATEWAY_REJECTED';
const GATEWAY_OUTCOME_UNKNOWN = 'GATEWAY_OUTCOME_UNKNOWN';
const GATEWAY_TRANSACTION_NOT_FOUND = 'GATEWAY_TRANSACTION_NOT_FOUND';
const RECONCILIATION_GRACE_MS = 120_000;
```

Resultado de cada fallo durante el cobro:

| Fallo | ¿Pudo cobrar? | Transacción |
| --- | --- | --- |
| Tokenización o tokens de aceptación (cualquier fallo) | No | `ERROR`, como hoy |
| `POST /transactions` de Wompi responde 4xx, salvo 408 | No | `ERROR`, `GATEWAY_REJECTED` |
| `POST /transactions` de Wompi: red, timeout, 408, 5xx, JSON inválido o sin `id` | No se sabe | `PENDING`, sin `gatewayTransactionId` |

Conciliación en `GetTransactionUseCase` para `PENDING` sin `gatewayTransactionId`:

| Búsqueda por referencia | Acción |
| --- | --- |
| Encontrada | Guarda `gatewayTransactionId` y finaliza si el estado es final |
| No existe y pasaron menos de 2 minutos desde `createdAt` | Devuelve `PENDING` |
| No existe y pasaron 2 minutos o más | Finaliza como `ERROR`, `GATEWAY_TRANSACTION_NOT_FOUND` |
| Wompi no responde | Devuelve `PENDING` |

### Frontend

```ts
// src/domain/payment.ts
type LegalIdType = 'CC' | 'CE' | 'NIT' | 'PP';
type CardForm = {
  number: string;
  holder: string;                // 5–60 caracteres
  legalIdType: LegalIdType | ''; // '' = sin elegir
  legalId: string;
  expiry: string;
  cvc: string;
};
type DeliveryForm = { fullName; email; phone; address; city; department }; // string; sin notes

// src/domain/transaction.ts (NUEVO)
type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';
type Transaction = {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  total: Money;
  cardBrand: CardBrand;
  cardLastFour: string;
  deliveryStatus: 'PENDING' | 'ASSIGNED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
};
type NewTransaction = { id: string; product: Product; card: CardForm; delivery: DeliveryForm };
interface TransactionRepository {
  create(input: NewTransaction): Promise<Result<Transaction, DomainError>>;
  findById(id: string): Promise<Result<Transaction, DomainError>>;
}

// src/domain/errors.ts: 4xx distinto de 404, con el code del backend
class RequestRejectedError extends DomainError { readonly code: string }

// src/domain/ports.ts
post<T>(path: string, body: unknown, options?: { timeoutMs?: number }): Promise<Result<T, DomainError>>;

const CREATE_TRANSACTION_TIMEOUT_MS = 45_000;
const POLL_INTERVAL_MS = 3_000;
const POLL_LIMIT_MS = 60_000;
const APPROVED_REDIRECT_MS = 8_000;
```

Estado Redux:

```ts
type CheckoutStep = 'idle' | 'form' | 'summary' | 'confirm' | 'payment';

checkout: {                      // persistido
  selectedProduct: Product | null;
  catalogSearch: string;         // '' o '?page=2&filter=camisa'
  delivery: DeliveryForm;
  step: CheckoutStep;
  transactionId: string | null;
};
payment: {                       // solo memoria
  card: CardForm;
  activeTransactionId: string | null; // descarta respuestas de otra transacción
  phase: 'idle' | 'creating' | 'polling' | 'slow' | 'final' | 'rejected' | 'not-created';
  transaction: Transaction | null;
  error: SerializedError | null;
};
```

Significado de `phase` dentro del paso `payment`:

| `phase` | Cuándo |
| --- | --- |
| `creating` | El `POST` está en curso |
| `polling` | La transacción está `PENDING`, o no se conoce el resultado del `POST` |
| `slow` | Pasaron 60 s sin estado final |
| `final` | Hay un estado final |
| `rejected` | El `POST` respondió 4xx: no se creó ninguna transacción |
| `not-created` | El `GET` respondió 404 tres veces seguidas: el `POST` no llegó |

Persistencia:

- Clave `store:v4`, versión `4`, lista blanca `['checkout']`. `store:v3` deja de leerse y no se borra.
- `transactionId` se guarda **antes** de enviar el `POST`.
- El slice `payment` nunca se persiste. Incluye la identificación del titular.

### Pantallas del paso `payment`

| Situación | Título | Acciones |
| --- | --- | --- |
| `creating` o `polling` | "Procesando tu pago…" | Ninguna. `Esc` y el clic en el fondo no hacen nada |
| `APPROVED` con entrega `ASSIGNED` | "¡Pago aprobado!" | "Volver al catálogo" y redirección a los 8 s |
| `APPROVED` con entrega `CANCELLED` | "Pago aprobado, pero sin unidades disponibles" | "Volver al catálogo", sin redirección |
| `DECLINED` o `VOIDED` | "Pago rechazado" | "Intentar de nuevo" y "Volver al catálogo" |
| `ERROR` | "No pudimos procesar el pago" | "Intentar de nuevo" y "Volver al catálogo" |
| `slow` | "Tu pago sigue en proceso" | "Consultar de nuevo" y "Volver al catálogo" |
| `rejected` | "No pudimos iniciar el pago" | "Editar datos" y "Volver al catálogo" |
| `not-created` | "El pago no llegó a iniciarse" | "Intentar de nuevo" y "Volver al catálogo" |

- Si hay transacción, se muestran la referencia, el total y la tarjeta enmascarada.
- El caso aprobado sin unidades indica: "Guarda la referencia para gestionar el reembolso."

Mensajes de `rejected` según el `code` del backend:

| `code` | Mensaje |
| --- | --- |
| `INSUFFICIENT_STOCK` | "Ya no quedan unidades de este producto." |
| `NOT_FOUND` | "Este producto ya no está disponible." |
| `CARD_EXPIRED` | "La tarjeta está vencida." |
| `INVALID_CARD_NUMBER` | "Número de tarjeta inválido." |
| `UNSUPPORTED_CARD_BRAND` | "Solo aceptamos VISA o MasterCard." |
| `INVALID_LEGAL_ID` | "Número de identificación inválido." |
| `TOO_MANY_REQUESTS` | "Hay demasiadas solicitudes. Espera un minuto." |
| cualquier otro | "Revisa los datos e inténtalo de nuevo." |

Qué `id` usa cada reintento:

| Origen | `id` | Paso siguiente |
| --- | --- | --- |
| `DECLINED`, `VOIDED` o `ERROR` | nuevo | `form`, con la tarjeta vacía y la entrega precargada |
| `rejected` | nuevo | `form`, con todos los datos |
| `not-created` | el mismo | `confirm`, o `form` si ya no hay tarjeta en memoria |

### Archivos que aparecen o cambian

```
storeBackend/
├── src/domain/models/                      customer.ts, transaction.ts
├── src/domain/ports/                       payment-gateway.port.ts, transaction-repository.port.ts
├── src/application/use-cases/              create-transaction, get-transaction
├── src/infrastructure/adapters/            typeorm-transaction-repository, wompi-payment-gateway
├── src/infrastructure/http/                create-transaction.request.dto.ts, transactions.controller.ts
├── test/                                   tests de los anteriores y transactions.e2e-spec.ts
└── README.md

storeFrontend/
├── src/domain/                             payment.ts, errors.ts, ports.ts, transaction.ts (NUEVO)
├── src/application/                        create-transaction.use-case.ts (NUEVO)
│                                           get-transaction.use-case.ts (NUEVO)
├── src/infrastructure/                     axios-http-client.ts, container.ts, persistence.middleware.ts
│                                           http-transaction.repository.ts (NUEVO)
│                                           transaction.mapper.ts (NUEVO)
├── src/presentation/state/                 checkout.slice.ts
├── src/presentation/components/            PaymentFormModal.tsx, PaymentSummary.tsx
│                                           PaymentResult.tsx y .module.css (NUEVOS)
├── src/presentation/pages/                 CheckoutPage.tsx, ProductListPage.tsx
├── src/test/                               tests de los anteriores, fixtures.ts y test-container.ts
└── README.md
```

## Implementation plan

Requisito previo: commitear el trabajo de la SPEC 03 del backend, hoy sin commitear en `spec-03-transaccion-pago-wompi`.
La rama `spec-04-integracion-pago-transacciones` se crea en los dos repositorios. En `storeBackend` parte de esa rama.

1. **Comprobar la búsqueda por referencia en Wompi.** Probar `GET /transactions?reference={reference}` en sandbox con la llave privada y una transacción existente. Anotar en el `README.md` del backend la forma de la respuesta. Si el endpoint no existe, `findTransactionByReference` devuelve siempre `ServiceUnavailableError`. En ese caso la transacción queda `PENDING`, nunca `ERROR`, y el límite se documenta.
2. **Backend: identificación obligatoria.** Añadir `isValidLegalId(type, value)` a `customer.ts`. Hacer obligatorios ambos campos en `CustomerDto` y en `CustomerData`. Validar el formato en `CreateTransactionUseCase` con `INVALID_LEGAL_ID`. Tests de cada tipo con valores límite. Verificar: `npm test` pasa.
3. **Backend: `POST` idempotente.** Añadir `id` (`@IsUUID()`) al DTO, al comando y a `createPending`. El caso de uso busca primero la transacción por `id` y aplica la tabla de idempotencia. `createPending` inserta con `ON CONFLICT (id) DO NOTHING` y, si `created` es `false`, no se cobra. Tests: repetición, conflicto y carrera de dos `POST` con el mismo `id`.
4. **Backend: resultado desconocido.** En `WompiPaymentGatewayAdapter.createTransaction`, separar `GATEWAY_REJECTED` de `GATEWAY_OUTCOME_UNKNOWN` según la tabla. En `CreateTransactionUseCase`, el segundo caso devuelve la transacción `PENDING` sin finalizarla. Tests de cada fila de la tabla.
5. **Backend: conciliación.** Implementar `findTransactionByReference` en el adaptador y la tabla de conciliación en `GetTransactionUseCase`, con `now` inyectado. Tests de las cuatro filas y del límite exacto de 2 minutos.
6. **Backend: e2e y documentación.** Actualizar `test/transactions.e2e-spec.ts`, Swagger y `README.md`. Verificar: `npm run lint`, `npm run build`, `npm run test:cov` y `npm run test:e2e` pasan.
7. **Frontend: dominio y formulario.** Añadir la identificación a `CardForm` y quitar `notes` de `DeliveryForm`. Ajustar el titular a 5–60 caracteres y el email a 150 como máximo. En `PaymentFormModal`, añadir un `select` y un campo de texto después de "Titular", con los mismos errores accesibles. Cambiar el tipo borra el número. Pasar a `store:v4`. Tests de dominio, formulario y persistencia.
8. **Frontend: acceso HTTP.** Crear `transaction.ts` y `RequestRejectedError`. Añadir `post` a `HttpClient` y a `AxiosHttpClient`. `mapHttpError` conserva el `code` del backend en los 4xx distintos de 404. Tests del adaptador.
9. **Frontend: repositorio y casos de uso.** Crear el mapper con validación de la respuesta, `HttpTransactionRepository` y los dos casos de uso. Registrarlos en `createContainer` junto a `generateTransactionId` (`crypto.randomUUID`). Tests del cuerpo exacto enviado y de respuestas inválidas.
10. **Frontend: estado.** Ampliar los slices con los campos del modelo. `selectProduct` recibe `{ product, catalogSearch }`. Crear los thunks `startPayment` y `pollTransaction`. `startPayment` solo actúa en el paso `confirm`, guarda el `id` y después envía el `POST`. Un 201 borra la tarjeta de memoria. Red, timeout y 5xx pasan a `polling`. Tests de cada transición.
11. **Frontend: pantalla de pago.** Crear `PaymentResult.tsx`, un backdrop con `role="dialog"` y un texto `role="status"` para los cambios de estado. Contiene el sondeo, el límite de 60 s y la redirección de 8 s, con los temporizadores cancelados al desmontar. Los errores del `GET` distintos de 404 no detienen el sondeo. Tests con fake timers de cada fila de la tabla de pantallas.
12. **Frontend: conectar el flujo.** Activar "Confirmar pago" en `PaymentSummary` y quitar el aviso de la pasarela. `CheckoutPage` muestra `PaymentResult` en el paso `payment` y retoma el sondeo tras recargar. "Volver al catálogo" despacha `clearSelection`, y la página redirige a `/` con `catalogSearch`. `ProductListPage` guarda la búsqueda actual al pulsar "Pagar". Tests de página.
13. **Frontend: documentación y prueba real.** Actualizar `README.md` con el flujo, la identificación, `store:v4` y la tarjeta de rechazo `4111 1111 1111 1111`. Probar contra Wompi sandbox un pago aprobado y uno rechazado. Verificar: `npm run lint`, `npm run build` y `npm run test:cov` pasan.

## Acceptance criteria

**Backend**

- [ ] `POST` sin `id`, sin `legalIdType` o sin `legalId` responde 400.
- [ ] `legalIdType: "CC"` con `legalId: "123"` responde 400 `INVALID_LEGAL_ID`.
- [ ] La transacción creada tiene el mismo `id` que se envió.
- [ ] Dos `POST` con el mismo `id`, seguidos o simultáneos, dejan una fila en `transactions` y hacen un solo cobro en Wompi.
- [ ] Repetir un `POST` ya aprobado que vendió la última unidad responde 201 `APPROVED`, no 409.
- [ ] Un `id` existente con otro `productId` responde 409 `TRANSACTION_ID_CONFLICT`.
- [ ] Un timeout de Wompi al crear el cobro responde 201 con `status: "PENDING"`.
- [ ] Un 422 de Wompi al crear el cobro responde 201 con `status: "ERROR"` y `statusMessage: "GATEWAY_REJECTED"`.
- [ ] El `GET` de una transacción `PENDING` sin `gatewayTransactionId`, encontrada por referencia como `APPROVED`, responde `APPROVED` y descuenta el stock una sola vez.
- [ ] Si la búsqueda no encuentra nada, el `GET` responde `PENDING` antes de 2 minutos y `ERROR` a partir de 2 minutos.
- [ ] `npm run lint`, `npm run build`, `npm run test:cov` (≥ 80 %) y `npm run test:e2e` pasan.

**Formulario**

- [ ] La sección "Tarjeta" muestra "Tipo de identificación" con 4 opciones y "Número de identificación".
- [ ] "Ver resumen" sin identificación muestra los dos errores y no abre el resumen.
- [ ] Un titular de 4 letras muestra "Escribe el nombre como aparece en la tarjeta".
- [ ] El campo "Notas" no aparece.
- [ ] `localStorage['store:v4']` no contiene número, titular, vencimiento, CVC ni identificación.

**Pago**

- [ ] "Pagar {total}" abre la confirmación, y "Confirmar pago" está habilitado.
- [ ] "Confirmar pago" envía un único `POST`, también con doble clic.
- [ ] `localStorage['store:v4']` contiene `transactionId` antes de enviar el `POST`.
- [ ] El cuerpo del `POST` coincide con la tabla de origen de datos y no incluye campos adicionales.
- [ ] Mientras está `PENDING` hay un `GET` cada 3 s y se ve "Procesando tu pago…".
- [ ] Con `4242 4242 4242 4242` en sandbox se ve "¡Pago aprobado!" con la referencia y el total.
- [ ] Con `4111 1111 1111 1111` en sandbox se ve "Pago rechazado" y el stock no cambia.
- [ ] Un pago aprobado vuelve solo al catálogo a los 8 s. Uno rechazado no redirige.
- [ ] Al volver, el catálogo conserva la página y la búsqueda de origen y muestra una unidad menos del producto.
- [ ] A los 60 s en `PENDING` se ve "Tu pago sigue en proceso" y se detiene el sondeo. "Consultar de nuevo" lo reanuda.
- [ ] Un timeout o un 5xx del `POST` inicia el sondeo con el mismo `id`, sin mostrar un fallo.
- [ ] Recargar durante el pago retoma el sondeo sin enviar otro `POST`.
- [ ] Tres 404 seguidos muestran "El pago no llegó a iniciarse", y el reintento usa el mismo `id`.
- [ ] "Intentar de nuevo" tras un rechazo usa un `id` nuevo, con la entrega precargada y la tarjeta vacía.
- [ ] Un 409 `INSUFFICIENT_STOCK` muestra "Ya no quedan unidades de este producto."
- [ ] `APPROVED` con entrega `CANCELLED` muestra el aviso de reembolso y no redirige.
- [ ] A 375 px, la pantalla de pago se ve sin scroll horizontal y con todos los botones visibles.
- [ ] `npm run lint`, `npm run build` y `npm run test:cov` (≥ 80 %) pasan.

## Decisions

- **Sí:** corregir en el backend lo necesario para integrar. **No:** solo adaptar el frontend. Dejaría cobros reales registrados como `ERROR`.
- **Sí:** un fallo con resultado desconocido queda `PENDING` y se concilia por referencia. La `reference` es única y ya se envía a Wompi.
- **Sí:** margen de 2 minutos antes de dar por inexistente un cobro. El `POST` tarda como máximo unos 30 s en llamadas a Wompi.
- **Sí:** el frontend genera el `id` de la transacción. Permite reintentar y recargar sin doble cobro, y no cambia tablas.
- **No:** limitarse a ampliar el timeout. Recargar durante el `POST` dejaría un cobro sin rastro en la interfaz.
- **No:** columna o cabecera `Idempotency-Key` aparte. El `id` ya cumple esa función.
- **Sí:** el cliente (`customers`) es el titular de la tarjeta. Nombre e identificación corresponden a la misma persona.
- **No:** usar como cliente a quien recibe. Mezclaría el nombre de una persona con la identificación de otra.
- **Sí:** identificación obligatoria y validada en los dos lados. La identificación vive en `CardForm`, que nunca se persiste.
- **Sí:** mantener el paso "Confirma tu pago". Decisión del usuario. La transacción se crea en "Confirmar pago", no en "Pagar {total}".
- **No:** crear la transacción desde el resumen. Era la opción recomendada, descartada por el usuario.
- **Sí:** volver al catálogo, que ya muestra descripción, precio y stock. **No:** página de detalle. Necesita un endpoint nuevo.
- **Sí:** redirección automática solo si se aprueba. En un fallo, el cliente necesita leer el motivo y poder reintentar.
- **Sí:** parar el sondeo a los 60 s sin dar el pago por fallido. **No:** sondeo sin límite. La espera podría no terminar.
- **Sí:** quitar "Notas". **No:** añadir una columna. Esta API no gestiona el esquema de la base de datos.
- **Sí:** borrar la tarjeta de memoria al recibir el 201. Ya no hace falta, y un reintento exige escribirla otra vez.
- **Sí:** una sola cuota, sin selector. El enunciado no pide cuotas.
- **Sí:** una sola spec para los dos repositorios, guardada en `storeFrontend`. El contrato cambia en ambos a la vez.
- **Sí:** `store:v4` sin migración. Como mucho, hay que elegir el producto y escribir la entrega de nuevo.

## Risks

| Risk | Mitigation |
| --- | --- |
| La documentación consultada de Wompi no confirma la búsqueda por referencia | Es el paso 1 del plan. Sin ese endpoint, la transacción queda `PENDING` y se revisa a mano en Wompi. |
| El cliente cierra la página y nadie consulta: la transacción queda `PENDING` y el stock no baja | Cualquier `GET` posterior la finaliza. El webhook va en otra spec. |
| El precio guardado en el navegador está desactualizado o manipulado | Riesgo aceptado en la SPEC 03 del backend, que solo comprueba la suma. |
| Frontend y backend se despliegan por separado y el `POST` cambia de contrato | Desplegar los dos a la vez. El frontend actual todavía no usa el `POST`. |
| Los datos de tarjeta pasan por el backend | HTTPS fuera de local. No se guardan ni se registran en logs. |
| El límite de 100 peticiones por minuto afecta a varios clientes tras la misma IP | Cada pago hace unas 20 consultas. Un 429 no detiene el sondeo. |
| `crypto.randomUUID` no existe en HTTP fuera de `localhost` | Servir por HTTPS. El generador está inyectado y se puede sustituir. |
| Los tests del backend usan mocks y no prueban Wompi ni la base de datos real | Prueba manual en sandbox en el paso 13, con comprobación del stock. |

## What is **not** in this spec

- Página y endpoint de detalle de producto.
- Webhook de Wompi y job de conciliación.
- Reembolsos y anulaciones.
- Importes y tarifas calculados en el backend.
- Selector de cantidad y de cuotas.
- Notas de entrega y otros medios de pago.
- Historial de compras y comprobantes.
- Cambios en las tablas de la base de datos.

Cada uno de estos, cuando llegue, va en su propia spec.
