# storeFrontend

SPA de tienda en React 18 + TypeScript estricto. Muestra un catálogo de productos y cobra con tarjeta a través del backend.
La aplicación es mobile-first, conserva la selección del usuario al refrescar y tiene cobertura de tests superior al 80 %.

Esta versión (SPEC 01 a SPEC 04) contiene el esqueleto de arquitectura, el catálogo conectado al backend y el flujo completo de pago con tarjeta:

- Catálogo en `/` alimentado por `GET /api/v1/products`, con estados de carga (skeleton), error con "Reintentar", vacío y con datos.
- Paginación Anterior/Siguiente y búsqueda con debounce, ambas guardadas en la URL (`/?page=2&filter=camisa`).
- Cada tarjeta muestra imagen, nombre, SKU, descripción, precio en COP y unidades disponibles.
  Las imágenes de producto viven en `public/images/` (WebP 400×300, fotos de Unsplash) y el backend debe devolver
  `imageUrl` como ruta relativa, por ejemplo `/images/teclado.webp`.
- Botón "Pagar" que guarda una copia del producto elegido y navega a `/checkout`.
- `/checkout` muestra el producto elegido y abre el flujo de pago: formulario de tarjeta y entrega, resumen con tarifas, confirmación, cobro y resultado (ver [Flujo de checkout](#flujo-de-checkout)).
  Sin producto elegido vuelve al catálogo.

## Requisitos

- Node 22 (ver `.nvmrc`) y npm.

```bash
nvm use
npm install
cp .env.example .env
npm run dev
```

`npm run dev` necesita el backend levantado (ver [Levantar el backend en local](#levantar-el-backend-en-local)).

## Stack

| Pieza       | Elección                                    |
| ----------- | ------------------------------------------- |
| Build y dev | Vite                                        |
| UI          | React 18, React Router                      |
| Estado      | Redux Toolkit + react-redux                 |
| HTTP        | axios, detrás del puerto `HttpClient`       |
| Estilos     | CSS Modules + variables CSS, flexbox y grid |
| Tests       | Jest + React Testing Library (`@swc/jest`)  |
| Calidad     | TypeScript `strict`, ESLint, Prettier       |

## Arquitectura

Cuatro capas globales en `src/`, sin carpetas por módulo. Los archivos pequeños relacionados se agrupan en uno solo.
La configuración global queda fuera de las capas: `.env*` y los configs de herramientas en la raíz, y `src/config/` para el env tipado.

```
src/
├── main.tsx                  arranque: crea contenedor y store, monta <App>
├── config/                   env.ts (único lector de import.meta.env) y validación (app-env.ts)
├── domain/
│   ├── result.ts             Result<T, E>
│   ├── errors.ts             DomainError, NetworkError, NotFoundError, RequestRejectedError, UnexpectedError
│   ├── product.ts            Product, Money, ProductQuery, Page<T>, PageMeta, puerto ProductRepository
│   ├── payment.ts            CardForm, DeliveryForm, identificación, validación, marca, Luhn, tarifas y resumen
│   ├── transaction.ts        Transaction, NewTransaction, tiempos del sondeo, puerto TransactionRepository
│   └── ports.ts              StoragePort, HttpClient
├── application/
│   └── get-products / create-transaction / get-transaction .use-case.ts
├── infrastructure/
│   ├── axios-http-client.ts
│   ├── product.mapper.ts     ProductDto, ProductPageDto, validación y mappers
│   ├── http-product.repository.ts
│   ├── transaction.mapper.ts cuerpo del POST, validación de la respuesta y mapper
│   ├── http-transaction.repository.ts
│   ├── local-storage.adapter.ts / persistence.middleware.ts
│   ├── container.ts          composition root (createContainer)
│   └── store.ts              createAppStore, RootState, AppDispatch
├── presentation/
│   ├── App.tsx               App, rutas y layout
│   ├── DependenciesContext.tsx, hooks.ts, format-money.ts
│   ├── state/                product.slice.ts (slice + thunk + selectores),
│   │                         checkout.slice.ts (slices checkout y payment, thunks del pago + selectores)
│   ├── components/           ProductCard (+ skeleton), CatalogControls (SearchBox + Pagination),
│   │                         PaymentFormModal (+ CardBrandLogo), PaymentSummary (resumen y confirmación),
│   │                         PaymentResult (progreso, sondeo y resultado)
│   ├── pages/                ProductListPage, CheckoutPage
│   └── styles/               tokens.css y global.css
└── test/                     helpers de test (renderWithProviders, contenedor de test)
```

Aliases: `@domain/*`, `@application/*`, `@infrastructure/*`, `@presentation/*`, `@config/*`.

### Reglas de dependencia

- `domain` no importa React, Redux, axios ni nada de `infrastructure` o `presentation`.
- `application` depende solo de `domain` y de puertos.
- `infrastructure` implementa puertos y convierte DTO en entidades con mappers.
- `presentation` contiene React, Redux (slices, thunks, selectores) y CSS. De `infrastructure` solo importa tipos (`RootState`, `Container`), nunca valores.
- Solo `src/infrastructure/container.ts` instancia adapters y casos de uso.
- Los casos de uso devuelven `Result` y nunca lanzan errores de negocio.
- Los thunks traducen `Result` en `fulfilled` o en `rejectWithValue({ code, message })`.

ESLint aplica estas reglas con `no-restricted-imports` (ver `eslint.config.js`). Un import prohibido hace fallar `npm run lint`.

### Errores y Result

`src/domain/result.ts` define `Result<T, E>` para programación orientada a raíles (ROP).
Expone `ok`, `fail`, `isOk`, `isFail`, `map`, `flatMap`, `flatMapAsync`, `mapError` y `match`.

Los errores de dominio son valores, no excepciones:

| Error                  | Código                                       | Cuándo                                     |
| ---------------------- | -------------------------------------------- | ------------------------------------------ |
| `NetworkError`         | `NETWORK_ERROR`                              | sin respuesta, timeout (también 408) o 5xx |
| `NotFoundError`        | `NOT_FOUND`                                  | 404                                        |
| `RequestRejectedError` | el `code` del backend, p. ej. `CARD_EXPIRED` | cualquier otro 4xx                         |
| `UnexpectedError`      | `UNEXPECTED_ERROR`                           | respuesta con forma inválida y otros casos |

## Inyección de dependencias

`src/infrastructure/container.ts` es el composition root. `createContainer(env)` crea los adapters y los casos de uso:

```ts
type Container = {
  useCases: {
    getProducts: GetProductsUseCase;
    createTransaction: CreateTransactionUseCase;
    getTransaction: GetTransactionUseCase;
    generateTransactionId: () => string; // crypto.randomUUID: necesita HTTPS o localhost
  };
  storage: StoragePort;
};
```

Las dependencias llegan a su destino por dos vías:

1. **Thunks:** `createAppStore` pasa `container.useCases` como `extraArgument` del middleware thunk.
   `fetchProducts(query)` llama a `extra.getProducts.execute(query)` sin conocer ningún adapter.
2. **Componentes:** `<DependenciesProvider value={container}>` y el hook `useDependencies()`.

En los tests, `createTestContainer()` crea un contenedor con un repositorio falso y almacenamiento en memoria.
`createAppStore({ container })` crea un store aislado por test.

### Cambiar de adapter

`createContainer` crea siempre `HttpProductRepository` sobre `AxiosHttpClient`, contra `VITE_API_BASE_URL`.
SPEC 02 eliminó el modo mock: ya no hay repositorio en memoria, ni variable para activarlo, ni imágenes dummy.
Los tests siguen sin red: usan `createTestContainer()`, con `findPage` mockeado.

Para añadir otro adapter, implementa el puerto (`ProductRepository`) y elígelo en `createContainer`. Nada más cambia.

### Contrato HTTP de productos

Lo define el backend (`storeBackend`, spec `01-listado-productos`):

```ts
// GET {VITE_API_BASE_URL}/products?page=2&filter=camisa -> 200
type ProductDto = {
  id: string; // UUID
  sku: string;
  name: string;
  description: string;
  price: number; // pesos COP, entero > 0
  stock: number; // entero >= 0
  imageUrl: string;
};
type ProductPageDto = {
  items: ProductDto[];
  meta: { page: number; limit: number; totalItems: number; totalPages: number };
};
```

- Query: `page` (entero ≥ 1) y `filter` (busca por nombre, SKU o descripción; máx. 200 caracteres).
  El frontend nunca envía `limit`, así que se usa el valor por defecto del backend, 5 productos por página.
- `filter` no se envía si está vacío. `GetProductsUseCase` lo recorta con `trim` y lo limita a 200 caracteres.
- `product.mapper.ts` valida la respuesta completa (`isProductPageDto`): `price` entero > 0 y `meta` con enteros
  (`page ≥ 1`, `limit ≥ 1`, `totalItems ≥ 0`, `totalPages ≥ 0`). Cualquier otra forma da `UnexpectedError`.
- Errores: `400` → `RequestRejectedError`; sin respuesta, timeout o `5xx` → `NetworkError`.
- El dominio trabaja en pesos enteros: `Money = { amount, currency: 'COP' }`. `formatMoney` no divide entre 100.

### Contrato HTTP de transacciones

Lo define el backend (`storeBackend`, README, sección "Transacciones de pago con tarjeta"):

- `POST /transactions` crea y cobra. Timeout de 45 s, porque el backend encadena hasta 3 llamadas a Wompi.
- `GET /transactions/:id` devuelve el estado. Usa el timeout normal.

El cuerpo del `POST` se construye en `transaction.mapper.ts`:

| Campo                                      | Origen                                        |
| ------------------------------------------ | --------------------------------------------- |
| `id`                                       | UUID v4 generado al pulsar "Confirmar pago"   |
| `quantity`, `card.installments`            | siempre `1`                                   |
| `amounts`                                  | `calculatePaymentSummary(product)`            |
| `customer.fullName`, `card.cardHolder`     | titular de la tarjeta                         |
| `customer.legalIdType`, `customer.legalId` | identificación del titular                    |
| `customer.email`, `customer.phoneNumber`   | email y teléfono de "Entrega"                 |
| `delivery.*`                               | datos de "Entrega"; `country` es siempre `CO` |

Repetir el `POST` con el mismo `id` nunca cobra dos veces: el backend devuelve la transacción guardada.

#### Levantar el backend en local

El frontend no tiene modo mock: para `npm run dev` hace falta el backend.
Acepta peticiones de cualquier origen, así que no hay que configurar CORS.

## URL del catálogo

La URL es la fuente de verdad de la página y del filtro: sobrevive al refresco, el botón Atrás funciona y el enlace se puede compartir.
La página 1 y el filtro vacío no aparecen en la URL.

| URL                                    | Resultado                                                       |
| -------------------------------------- | --------------------------------------------------------------- |
| `/`                                    | página 1, sin filtro                                            |
| `/?page=3`                             | página 3                                                        |
| `/?filter=camisa`                      | página 1 de la búsqueda "camisa"                                |
| `/?page=2&filter=camisa`               | página 2 de la búsqueda "camisa"                                |
| `/?page=0`, `/?page=abc`, `/?page=1.5` | se reemplaza por `/` (conservando `filter`), sin hacer petición |
| `/?page=9` con `totalPages = 3`        | se reemplaza por `/?page=3`                                     |

- **Búsqueda:** la caja (`maxLength` 200) espera 300 ms tras la última tecla. Después escribe el filtro recortado en la URL,
  quita `page` y usa `replace`, así el historial no se llena con cada tecla.
- **Paginador:** "Anterior", "Siguiente" y "Página X de Y", debajo de la rejilla. Cambia `page` con `push`.
  Se oculta si `totalPages ≤ 1`.
- **Sin resultados:** una búsqueda vacía muestra `No encontramos productos para "x".` y "Limpiar búsqueda".
  Sin filtro se mantiene el mensaje de catálogo vacío.
- **Respuestas fuera de orden:** el slice `product` guarda el `requestId` de la última petición y descarta las respuestas anteriores.

## Flujo de checkout

`/checkout` muestra la imagen, el nombre y el precio del producto elegido, y el botón "Pagar con tarjeta de crédito".
El botón está deshabilitado si el producto está agotado (`stock === 0`). El paso del flujo vive en `checkout.step`:

| Paso      | Qué se ve                                                                                                             |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| `idle`    | Solo la página de checkout.                                                                                           |
| `form`    | Modal "Datos de pago" (`PaymentFormModal`) con las secciones "Tarjeta" y "Entrega".                                   |
| `summary` | Backdrop "Resumen del pago" (`PaymentSummary`): producto, tarifa base, envío, total, tarjeta enmascarada y dirección. |
| `confirm` | Mismo backdrop: "Confirma tu pago", total y botón "Confirmar pago", que crea la transacción y cobra.                  |
| `payment` | Backdrop `PaymentResult`: progreso, sondeo y resultado. `Esc` y el clic en el fondo no hacen nada.                    |

- **Modal:** al abrir, el foco va al número de tarjeta; al cerrar ("Cancelar", la X o `Esc`) vuelve al botón de pago.
  El número se muestra en grupos de 4 (`4242 4242 4242 4242`) junto al logo de la marca (SVG inline de VISA o MasterCard).
  El vencimiento inserta la `/` tras el mes y el CVC es de tipo `password`.
- **Errores:** cada campo se valida al salir de él (blur). "Ver resumen" valida todos los campos y lleva el foco al primero inválido.
  Cada campo con error lleva `aria-invalid="true"` y su mensaje está enlazado con `aria-describedby`.
- **Resumen:** "Pagar {total}" pasa a la confirmación. "Editar datos", `Esc` o un clic en el fondo vuelven al modal.
  En la confirmación, "Volver", `Esc` o un clic en el fondo vuelven al resumen.
- **Conservar lo escrito:** cerrar el modal o el resumen no borra nada. Elegir otro producto en el catálogo vacía la tarjeta, conserva la entrega y deja el flujo cerrado.
- **Refresco:** la tarjeta no se persiste. Tras recargar en el resumen o en la confirmación, `CheckoutPage` vuelve al modal con la entrega precargada y la tarjeta vacía.

### Cobro y resultado

1. "Confirmar pago" genera el `id`, lo guarda en `store:v4` y después envía el `POST`. Un doble clic envía uno solo.
2. Con un `201` la tarjeta se borra de memoria. Si la transacción sigue `PENDING`, se consulta cada 3 s durante un máximo de 60 s.
3. Una caída de red, un timeout o un 5xx del `POST` no se muestran como fallo: pudo haber cobro, así que se consulta el mismo `id`.
4. Recargar la página durante el pago retoma el sondeo, sin enviar otro `POST`.

| Situación                               | Título                                         | Acciones                                    |
| --------------------------------------- | ---------------------------------------------- | ------------------------------------------- |
| `POST` en curso o transacción `PENDING` | "Procesando tu pago…"                          | ninguna                                     |
| `APPROVED`                              | "¡Pago aprobado!"                              | "Volver al catálogo"; vuelve solo a los 8 s |
| `APPROVED` con la entrega `CANCELLED`   | "Pago aprobado, pero sin unidades disponibles" | "Volver al catálogo"                        |
| `DECLINED` o `VOIDED`                   | "Pago rechazado"                               | "Intentar de nuevo" y "Volver al catálogo"  |
| `ERROR`                                 | "No pudimos procesar el pago"                  | "Intentar de nuevo" y "Volver al catálogo"  |
| 60 s sin estado final                   | "Tu pago sigue en proceso"                     | "Consultar de nuevo" y "Volver al catálogo" |
| el `POST` responde 4xx                  | "No pudimos iniciar el pago"                   | "Editar datos" y "Volver al catálogo"       |
| tres `404` seguidos al consultar        | "El pago no llegó a iniciarse"                 | "Intentar de nuevo" y "Volver al catálogo"  |

- Solo "El pago no llegó a iniciarse" reintenta con el mismo `id`. Los demás reintentos generan uno nuevo.
- "Volver al catálogo" conserva la página y la búsqueda de origen (`catalogSearch`) y pide el stock de nuevo.

### Reglas de validación

Funciones puras en `src/domain/payment.ts` (`validateCard(card, now)` y `validateDelivery(delivery)`). Devuelven `{}` si todo es válido.

| Campo         | Regla                                                    | Mensaje de error                                                  |
| ------------- | -------------------------------------------------------- | ----------------------------------------------------------------- |
| Número        | 16 dígitos, Luhn válido y marca VISA o MasterCard        | "Número de tarjeta inválido" o "Solo aceptamos VISA o MasterCard" |
| Titular       | 5–60 caracteres, solo letras (con tildes y ñ) y espacios | "Escribe el nombre como aparece en la tarjeta"                    |
| Tipo de id.   | obligatorio: `CC`, `CE`, `NIT` o `PP`                    | "Elige el tipo de identificación"                                 |
| Número de id. | según el tipo (tabla siguiente)                          | "Número de identificación inválido"                               |
| Vencimiento   | `MM/AA`, mes 01–12, no anterior al mes actual            | "Fecha inválida" o "La tarjeta está vencida"                      |
| CVC           | exactamente 3 dígitos                                    | "CVC inválido"                                                    |
| Nombre        | 3–80 caracteres tras `trim`                              | "Escribe tu nombre completo"                                      |
| Email         | formato `algo@dominio.tld`, máx. 150 caracteres          | "Email inválido"                                                  |
| Teléfono      | `^3\d{9}$` (celular colombiano)                          | "Teléfono celular de 10 dígitos"                                  |
| Dirección     | 5–120 caracteres tras `trim`                             | "Escribe la dirección de entrega"                                 |
| Ciudad        | 2–60 caracteres tras `trim`                              | "Escribe la ciudad"                                               |
| Departamento  | 2–60 caracteres tras `trim`                              | "Escribe el departamento"                                         |

La identificación es la del titular de la tarjeta, con las mismas reglas que el backend. Cambiar el tipo borra el número.

| Tipo  | Etiqueta              | Formato                   |
| ----- | --------------------- | ------------------------- |
| `CC`  | Cédula de ciudadanía  | 6 a 10 dígitos            |
| `CE`  | Cédula de extranjería | 6 a 10 dígitos            |
| `NIT` | NIT                   | 9 o 10 dígitos, sin guion |
| `PP`  | Pasaporte             | 5 a 20 letras o dígitos   |

Marca: VISA empieza por `4`; MasterCard por `51`–`55` o `2221`–`2720`. Cualquier otro prefijo no se acepta.

### Tarifas

Constantes en `src/domain/payment.ts`. Siempre se cobra 1 unidad del producto.

| Concepto       | Valor                               |
| -------------- | ----------------------------------- |
| `BASE_FEE`     | 3.000 COP                           |
| `SHIPPING_FEE` | 8.000 COP                           |
| Total          | precio del producto + 3.000 + 8.000 |

Ejemplo: un producto de 89.900 COP da un total de 100.900 COP.

### Tarjetas ficticias de prueba

Tienen formato real y no son tarjetas reales.

| Marca                | Número                | Resultado                          |
| -------------------- | --------------------- | ---------------------------------- |
| VISA                 | `4242 4242 4242 4242` | válida; aprobada en Wompi sandbox  |
| VISA                 | `4111 1111 1111 1111` | válida; rechazada en Wompi sandbox |
| MasterCard           | `5555 5555 5555 4444` | válida                             |
| MasterCard (serie 2) | `2223 0031 2200 3222` | válida                             |
| Inválida (Luhn)      | `4242 4242 4242 4241` | "Número de tarjeta inválido"       |
| American Express     | `3782 822463 10005`   | "Solo aceptamos VISA o MasterCard" |

Usa cualquier titular de al menos 5 letras, una identificación válida, un vencimiento futuro (p. ej. `12/30`) y un CVC de 3 dígitos.

## Persistencia

El estado sobrevive al refresco del navegador:

- `LocalStorageAdapter` implementa `StoragePort`. Tolera `localStorage` no disponible (modo privado) y JSON corrupto.
- `persistence.middleware.ts` guarda los slices de la lista blanca tras cada acción que los cambia.
- Clave: `store:v4`. Formato: `{ "version": 4, "state": { "checkout": { "selectedProduct": { ... }, "catalogSearch": "?page=2", "delivery": { ... }, "step": "payment", "transactionId": "…" } } }`.
- El slice `checkout` guarda una copia completa del producto elegido (`selectedProduct`). Así `/checkout` funciona aunque el producto no esté en la página cargada, y no pide nada al backend.
  También guarda la búsqueda de origen (`catalogSearch`), el borrador de entrega (`delivery`), el paso del flujo (`step`) y el `id` del pago (`transactionId`).
- Lista blanca: `checkout`. El slice `product` no se persiste: el stock se pide de nuevo en cada carga.
- **El slice `payment` (borrador de tarjeta y resultado) nunca se persiste:** vive solo en memoria. El número, el titular, su identificación, el vencimiento y el CVC nunca llegan a `localStorage`. Un test lo comprueba.
- Al arrancar, `createAppStore` rehidrata desde `StoragePort`. Un JSON inválido, otra versión o un `checkout` con forma incorrecta (producto, `delivery` sin sus 6 campos de texto, `step` desconocido o un paso `payment` sin `transactionId`) se descartan. La app arranca entonces con el estado inicial y `/checkout` redirige a `/`.
- Las claves antiguas `store:v1`, `store:v2` y `store:v3` ya no se leen. No se borran: son inofensivas.

## Variables de entorno

Copia `.env.example` a `.env`. `.env` y `.env.local` están en `.gitignore`.

| Variable               | Ejemplo                        | Descripción                                      |
| ---------------------- | ------------------------------ | ------------------------------------------------ |
| `VITE_API_BASE_URL`    | `http://localhost:3000/api/v1` | URL base de la API (http o https). Obligatoria.  |
| `VITE_HTTP_TIMEOUT_MS` | `10000`                        | Timeout HTTP en ms. Opcional, por defecto 10000. |

`src/config/env.ts` es el único archivo que lee `import.meta.env`. Valida los valores con `parseEnv` y falla al arrancar si alguno no es válido.
Jest no entiende `import.meta`, así que `jest.config.ts` sustituye ese módulo por `src/config/env.mock.ts`.

## Despliegue en AWS (Amplify Hosting)

La app es una SPA estática. Amplify la compila y publica por HTTPS con cada push a `main`.

| Archivo          | Qué define                                                                           |
| ---------------- | ------------------------------------------------------------------------------------ |
| `amplify.yml`    | Node de `.nvmrc`, `npm ci`, lint, tests y build. Si algo falla, no se publica.       |
| `customHttp.yml` | Cabeceras de seguridad (incluida la CSP) y caché de un año para `/assets` (con hash) |

1. Publica el backend con HTTPS y comprueba que `https://<API_DOMAIN>/api/v1/health` responde 200. Con HTTP, el navegador bloquea las llamadas por contenido mixto.
2. En la consola de Amplify: **Create new app** → **GitHub** → autoriza este repositorio → rama `main`. Amplify detecta `amplify.yml`.
3. Antes del primer despliegue, añade las variables de entorno:

   | Variable               | Valor                         |
   | ---------------------- | ----------------------------- |
   | `VITE_API_BASE_URL`    | `https://<API_DOMAIN>/api/v1` |
   | `VITE_HTTP_TIMEOUT_MS` | `10000` (opcional)            |

4. Despliega y, en **Hosting → Rewrites and redirects**, deja esta única regla. Sin ella, recargar `/checkout` da 404:

   ```json
   [{ "source": "/<*>", "target": "/index.html", "status": "404-200" }]
   ```

5. Comprueba que el catálogo carga con imágenes, que recargar `/checkout` funciona y que un pago de prueba termina.

- Las variables `VITE_*` se incrustan al compilar: tras cambiarlas hay que volver a desplegar. Son públicas, así que nunca pongas secretos en ellas.
- El navegador llama directamente a la API. No la pases por un rewrite de Amplify: el `POST` de un pago puede tardar hasta 45 s y el proxy podría cortarlo antes.

## Comandos

| Comando            | Qué hace                                     |
| ------------------ | -------------------------------------------- |
| `npm run dev`      | Servidor de desarrollo de Vite               |
| `npm run build`    | Type-check (`tsc -b`) y build de producción  |
| `npm run preview`  | Sirve el build de producción                 |
| `npm run lint`     | ESLint, incluidas las reglas de capas        |
| `npm run format`   | Formatea con Prettier                        |
| `npm test`         | Ejecuta los tests                            |
| `npm run test:cov` | Tests con cobertura (umbral global del 80 %) |

## Tests y cobertura

Los tests viven en `src/test/`, replicando la estructura de capas (`src/test/domain/…`, `src/test/presentation/…`), junto a los helpers de test (`*.test.ts` / `*.test.tsx`).
`jest.environment.cjs` amplía jsdom con las APIs Fetch de Node, que React Router necesita.

Resultado de `npm run test:cov` (28 suites, 431 tests):

| Métrica    | Cobertura |
| ---------- | --------- |
| Sentencias | 99.25 %   |
| Ramas      | 98.92 %   |
| Funciones  | 100 %     |
| Líneas     | 99.35 %   |

Los tests de página montan las rutas con un router en memoria (`initialEntries`) y usan fake timers para el debounce.
Cubren cada rama de la normalización de la URL, la búsqueda, la paginación y el descarte de respuestas obsoletas.

Los tests del pago cubren cada regla de validación y cada tarjeta ficticia, los prefijos límite de MasterCard y el vencimiento en el mes actual y en el anterior.
`validateCard` recibe `now`, y los tests del modal usan fake timers con una fecha fija.
Los tests de componentes cubren el formato del número, los logos, los errores en blur y al enviar, cada transición de paso, `Esc` y el clic en el fondo.
Un test escribe una tarjeta con el `LocalStorageAdapter` real y comprueba que `localStorage['store:v4']` no contiene ningún dato de la tarjeta.

`PaymentResult.test.tsx` usa fake timers y cubre cada fila de la tabla de resultados, el sondeo, los límites de 60 s y de tres 404, y la redirección de 8 s.

Quedan fuera de la medición `main.tsx`, `src/config/env.ts` (solo lee `import.meta.env`), los helpers de `src/test` y los archivos que solo declaran tipos (puertos y DTO).

## Diseño

- Mobile-first con referencia iPhone SE (375 px): catálogo de una columna, y caja de búsqueda y paginador a todo el ancho, sin scroll horizontal.
- A 375 px, el modal de pago ocupa toda la pantalla, con scroll vertical interno y los botones al final. El resumen es una hoja anclada abajo.
  Desde 600 px ambos se muestran centrados, con un ancho máximo de 480 px.
- La rejilla pasa a 2 columnas desde 600 px, a 3 desde 960 px y a 4 desde 1200 px.
- Tokens de color, tipografía, espaciado y radios en `src/presentation/styles/tokens.css`.
- Las imágenes usan `loading="lazy"`, `width` y `height` explícitos, `aspect-ratio` y `object-fit: cover`.
