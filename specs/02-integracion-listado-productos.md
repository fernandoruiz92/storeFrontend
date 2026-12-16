# SPEC 02 — Integración del catálogo con el listado paginado y filtrable de productos del backend

> **Status:** Implementado
> **Depends on:** SPEC 01
> **Date:** 2026-12-16
> **Objective:** Conectar el catálogo de `/` con `GET /api/v1/products` del backend (`storeBackend`, spec `01-listado-productos`), con su contrato `{ items, meta }`, precios en pesos, paginación Anterior/Siguiente y búsqueda con debounce guardadas en la URL.

## Por qué existe esta spec

SPEC 01 fijó un contrato provisional (`ProductDto[]` con `priceInCents` y `currency`) y un repositorio en memoria para avanzar sin backend.
El backend ya implementa el endpoint real y su contrato es distinto:

| | Frontend (SPEC 01) | Backend real |
| --- | --- | --- |
| Respuesta | `ProductDto[]` | `{ items, meta: { page, limit, totalItems, totalPages } }` |
| Precio | `priceInCents` + `currency: 'COP'` | `price` en pesos enteros, sin moneda |
| Campos | — | `sku` además de los anteriores |
| Query | ninguna | `page` (≥ 1), `limit` (1–50, por defecto 5), `filter` (máx. 200) |

Esta spec adapta el frontend a ese contrato, elimina el modo mock y añade la paginación y la búsqueda a la UI.
Además, con paginación el producto elegido puede no estar en la página cargada. Por eso el checkout pasa a guardar una copia del producto en lugar de solo su id.

## Scope

**In:**

- Dominio `Product` con `sku` y precio en pesos: `Money = { amount, currency: 'COP' }`, con `amount` en pesos enteros.
- Tipos de dominio `ProductQuery` y `Page<T>`, y puerto `ProductRepository.findPage(query)` en lugar de `findAll()`.
- `GetProductsUseCase.execute(query)`: recorta el filtro con `trim`, lo descarta si queda vacío y lo limita a 200 caracteres.
- Puerto `HttpClient.get(path, params?)` con query params, implementado en `AxiosHttpClient`.
- `product.mapper.ts` con el nuevo contrato (`ProductDto` con `sku` y `price` en pesos, y `ProductPageDto`) y su validación.
- `HttpProductRepository.findPage` contra `GET /products?page=N&filter=x`. Nunca envía `limit` y usa el valor por defecto del backend, 5.
- Se elimina `InMemoryProductRepository`, la variable `VITE_USE_MOCK_API` y las imágenes dummy de `public/images/`.
- Slice `product` con `items`, `meta`, `status`, `error` y el `requestId` en curso. Las respuestas que llegan tarde se ignoran.
- La URL es la fuente de verdad de la página y del filtro: `/?page=2&filter=camisa`. La página 1 y el filtro vacío no aparecen en la URL.
- Normalización de la URL: un `page` no numérico, no entero o < 1 se elimina con `replace`. Un `page` mayor que `totalPages`, si `totalPages > 0`, se cambia por la última página con `replace`.
- Caja de búsqueda con debounce de 300 ms, `maxLength` 200 y vuelta a la página 1 al buscar.
- Paginador con "Anterior", "Siguiente" y el texto "Página X de Y". Se oculta si `totalPages ≤ 1`.
- Estado "sin resultados" de búsqueda: el mensaje `No encontramos productos para "x".` y el botón "Limpiar búsqueda". El catálogo vacío sin filtro conserva su mensaje actual.
- `ProductCard` muestra el `sku` como texto secundario (`SKU: CAM-001`).
- El slice `checkout` guarda `selectedProduct: Product | null` en lugar de `selectedProductId`. La clave de persistencia pasa a `store:v2`.
- `CheckoutPage` lee el producto del slice `checkout` y ya no pide productos.
- Tests actualizados y nuevos, y `README.md` actualizado.

**Out of scope (for future specs):**

- Endpoint de detalle `GET /products/:id` y revalidación del stock del producto elegido (llega con la spec de pago).
- Selector de tamaño de página (`limit`) en la UI.
- Ordenación configurable y filtros por precio o stock.
- Paginación numerada o "Cargar más".
- Caché de páginas ya visitadas.
- Borrar la clave huérfana `store:v1` de `localStorage`.
- Cambios en el backend.

## Data model

Contrato HTTP que consume `HttpProductRepository` (definido por el backend):

```ts
// GET /api/v1/products?page=2&filter=camisa -> 200
type ProductDto = {
  id: string;          // UUID
  sku: string;
  name: string;
  description: string;
  price: number;       // pesos COP, entero > 0
  stock: number;       // entero >= 0
  imageUrl: string;
};
type ProductPageDto = {
  items: ProductDto[];
  meta: { page: number; limit: number; totalItems: number; totalPages: number };
};
// Errores: 400 (parámetros inválidos) -> UnexpectedError; 503/5xx -> NetworkError (mapeo actual de AxiosHttpClient)
```

Dominio:

```ts
// src/domain/product.ts
type Money = { amount: number; currency: 'COP' };   // amount en pesos enteros
type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: Money;
  stock: number;
  imageUrl: string;
};
// isAvailable(product) se mantiene

type ProductQuery = { page: number; filter?: string };
type PageMeta = { page: number; limit: number; totalItems: number; totalPages: number };
type Page<T> = { items: T[]; meta: PageMeta };
const MAX_FILTER_LENGTH = 200;

interface ProductRepository {
  findPage(query: ProductQuery): Promise<Result<Page<Product>, DomainError>>;
}

// src/domain/ports.ts
type QueryParams = Record<string, string | number | undefined>; // undefined no se envía
interface HttpClient {
  get<T>(path: string, params?: QueryParams): Promise<Result<T, DomainError>>;
}
```

Aplicación:

```ts
// src/application/get-products.use-case.ts
class GetProductsUseCase {
  execute(query: ProductQuery): Promise<Result<Page<Product>, DomainError>>;
  // filter: trim, se descarta si queda vacío, se corta a MAX_FILTER_LENGTH
  // si el repositorio lanza -> Result.fail(new UnexpectedError())
}
```

Contenedor DI:

```ts
// src/infrastructure/container.ts
// createContainer(env) siempre crea HttpProductRepository(new AxiosHttpClient(...))
```

Estado Redux:

```ts
type RootState = {
  product: {
    items: Product[];
    meta: PageMeta | null;
    status: 'idle' | 'loading' | 'succeeded' | 'failed';
    error: { code: string; message: string } | null;
    currentRequestId: string | null; // solo se aplica la respuesta de la última petición
  };
  checkout: {
    selectedProduct: Product | null;
  };
};
// fetchProducts(query: ProductQuery) -> Page<Product>
// selectProduct(product: Product), clearSelection(), selectSelectedProduct
```

Persistencia:

- Clave `store:v2`, versión `2`, lista blanca `['checkout']`.
- `isCheckoutState` valida la forma completa de `selectedProduct`. Si no es válida, se descarta y se arranca con el estado inicial.
- La clave `store:v1` deja de leerse.

URL del catálogo:

| URL | Página | Filtro |
| --- | --- | --- |
| `/` | 1 | — |
| `/?page=3` | 3 | — |
| `/?filter=camisa` | 1 | `camisa` |
| `/?page=0`, `/?page=abc`, `/?page=1.5` | se reemplaza por `/` (conservando `filter`) | — |
| `/?page=9` con `totalPages = 3` | se reemplaza por `/?page=3` | — |

Variables de entorno (`.env.example`):

```
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_HTTP_TIMEOUT_MS=10000
```

Archivos que cambian:

```
src/
├── config/                 app-env.ts, env.ts, env.mock.ts   // sin useMockApi
├── domain/
│   ├── product.ts          // sku, Money en pesos, ProductQuery, Page, PageMeta, findPage
│   └── ports.ts            // HttpClient.get con params
├── application/
│   └── get-products.use-case.ts
├── infrastructure/
│   ├── axios-http-client.ts
│   ├── product.mapper.ts
│   ├── http-product.repository.ts
│   ├── in-memory-product.repository.ts    // SE ELIMINA
│   ├── persistence.middleware.ts          // store:v2
│   └── container.ts
├── presentation/
│   ├── hooks.ts                           // + useDebouncedValue
│   ├── format-money.ts                    // formatea pesos, sin /100
│   ├── state/product.slice.ts, checkout.slice.ts
│   ├── components/
│   │   ├── ProductCard.tsx / .module.css  // + sku
│   │   ├── CatalogControls.tsx            // NUEVO: SearchBox + Pagination
│   │   └── CatalogControls.module.css     // NUEVO
│   └── pages/ProductListPage.tsx / .module.css, CheckoutPage.tsx
└── test/                                  // fixtures, test-container y tests afectados
public/images/*.svg                        // SE ELIMINAN
.env.example, README.md
```

## Implementation plan

1. **Dominio y precio en pesos.** En `src/domain/product.ts`, `Money` pasa a `{ amount, currency }` y `Product` gana `sku`. Añadir `ProductQuery`, `PageMeta`, `Page<T>` y `MAX_FILTER_LENGTH`, y cambiar el puerto a `findPage(query)`. `formatMoney` formatea `amount` sin dividir entre 100. Actualizar `fixtures.ts` (precios en pesos, `sku`) y los tests de `product` y `format-money`. El resto de capas queda roto hasta el paso 3, así que este paso y los dos siguientes se verifican juntos al final del paso 3.
2. **HttpClient con query params.** `HttpClient.get(path, params?)` en `ports.ts`. `AxiosHttpClient` pasa `params` a axios y omite los `undefined`. Tests: los params llegan a axios y el mapeo de errores no cambia.
3. **Mapper, repositorio HTTP y caso de uso.** `product.mapper.ts` con `ProductDto` (`sku`, `price` entero > 0), `ProductPageDto`, `isProductPageDto` (meta con enteros: `page ≥ 1`, `limit ≥ 1`, `totalItems ≥ 0`, `totalPages ≥ 0`) y `toProductPage`. `HttpProductRepository.findPage` llama a `get('/products', { page, filter })`: una respuesta inválida da `UnexpectedError`. `GetProductsUseCase.execute(query)` normaliza el filtro y captura las excepciones. Eliminar `InMemoryProductRepository` y su test. Quitar `useMockApi` de `app-env.ts`, `env.ts`, `env.mock.ts` y `.env.example`. `createContainer` crea siempre el adapter HTTP. Actualizar `test-container.ts` (`findPage` mockeado) y los tests de mapper, repositorio, caso de uso, `app-env` y contenedor. Borrar `public/images/*.svg`. Verificar: `npm run build` y `npm test` pasan.
4. **Slices.** En `product.slice.ts`, `fetchProducts(query)` sin `condition`. Guarda `meta` y aplica `fulfilled`/`rejected` solo si `action.meta.requestId === currentRequestId`. Selectores `selectProducts`, `selectProductMeta`, `selectProductStatus` y `selectProductError`; se elimina `selectProductById`. En `checkout.slice.ts`, `selectedProduct: Product | null`, `selectProduct(product)`, `selectSelectedProduct` e `isCheckoutState` con validación completa del producto. En `persistence.middleware.ts`, `store:v2` y versión 2. Tests: respuesta obsoleta ignorada, `meta` guardada, rehidratación de `selectedProduct` válido e inválido, y `store:v1` ignorado. Verificar: `npm test` pasa.
5. **Checkout.** `CheckoutPage` usa `selectSelectedProduct`: muestra nombre y precio, o redirige a `/` si no hay selección. Ya no despacha `fetchProducts`. Actualizar sus tests: el producto se muestra tras rehidratar `store:v2` sin llamar al repositorio.
6. **Controles del catálogo.** `useDebouncedValue(value, delayMs)` en `hooks.ts`. `CatalogControls.tsx` con dos componentes:
   - `SearchBox`: `input type="search"`, etiqueta accesible "Buscar productos", placeholder "Buscar por nombre, SKU o descripción" y `maxLength={200}`.
   - `Pagination`: `nav aria-label="Paginación"`, "Anterior" deshabilitado en la página 1, "Siguiente" deshabilitado en la última y el texto "Página X de Y". No se renderiza si `totalPages ≤ 1`.

   Estilos mobile-first en `CatalogControls.module.css`. `ProductCard` muestra `SKU: {sku}`. Tests de los componentes y del hook con fake timers.
7. **Página de catálogo.** `ProductListPage` lee `page` y `filter` con `useSearchParams` y usa `parsePageParam` (entero ≥ 1 o `null`). Comportamiento:
   - **Página inválida:** `replace` sin `page` y sin petición.
   - **Fuera de rango:** si `page > totalPages` y `totalPages > 0`, `replace` a la última página.
   - **Búsqueda:** el input tiene estado local iniciado desde la URL. Su valor con debounce de 300 ms, recortado, actualiza `filter`, quita `page` y usa `replace`.
   - **Navegación de páginas:** "Anterior" y "Siguiente" cambian `page` con `push`.
   - **Peticiones:** cada cambio de `page` o `filter` en la URL despacha `fetchProducts({ page, filter })`.
   - **Estados y controles:** se mantienen los estados cargando, error con "Reintentar" (repite la consulta actual), vacío y con datos. `SKELETON_COUNT = 5`. El estado nuevo "sin resultados con filtro" incluye el botón "Limpiar búsqueda", que vacía el input y quita `filter` de la URL. La caja de búsqueda sigue visible en todos los estados. El paginador va debajo de la rejilla.

   Tests de página (con `MemoryRouter` en `initialEntries`): petición con defaults, `?page=2`, búsqueda con debounce y vuelta a la página 1, Anterior/Siguiente, `?page=abc`, `?page=9` con 3 páginas, sin resultados y "Limpiar búsqueda", reintento con la misma consulta, y selección de producto que guarda el producto completo y navega a `/checkout`.
8. **Documentación y verificación final.** Actualizar `README.md`: contrato de productos, URL del catálogo, eliminación del modo mock, variables, persistencia `store:v2` y cobertura. Verificar: `npm run lint`, `npm run build` y `npm run test:cov` pasan. Con el backend levantado (`CORS_ORIGINS=http://localhost:5173`), `npm run dev` muestra los productos reales.

## Acceptance criteria

- [ok] `src/infrastructure/in-memory-product.repository.ts` y `public/images/*.svg` no existen.
- [ok] Ningún archivo de `src/`, `.env.example` ni `README.md` contiene `VITE_USE_MOCK_API`, `useMockApi`, `priceInCents` ni `amountInCents`.
- [ok] Abrir `/` hace una petición `GET {VITE_API_BASE_URL}/products?page=1` sin `limit` ni `filter`.
- [ok] Con el backend levantado, `/` muestra como máximo 5 productos reales de la base de datos.
- [ok] Cada tarjeta muestra imagen, nombre, `SKU: …`, descripción, precio y unidades disponibles.
- [ok] Un producto con `price: 89900` se muestra formateado en COP como 89.900 pesos (misma salida que `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(89900)`).
- [ok] Con `totalPages > 1` se ven "Anterior", "Siguiente" y "Página X de Y"; con `totalPages ≤ 1` no se ve el paginador.
- [ok] En la página 1 "Anterior" está deshabilitado y en la última "Siguiente" está deshabilitado.
- [ok] Pulsar "Siguiente" en `/` navega a `/?page=2` y pide `page=2`; el botón Atrás del navegador vuelve a la página 1.
- [ok] Recargar `/?page=2&filter=camisa` muestra la página 2 de la búsqueda "camisa", con "camisa" escrito en la caja.
- [ok] Escribir en la caja de búsqueda hace una única petición 300 ms después de la última tecla, con `filter` recortado y `page=1`.
- [ok] Borrar el texto de la búsqueda quita `filter` de la URL y de la petición.
- [ok] La caja de búsqueda no admite más de 200 caracteres.
- [ok] `/?page=abc`, `/?page=0` y `/?page=1.5` se reemplazan por `/` sin hacer ninguna petición con ese `page`.
- [ok] `/?page=9` con `totalPages = 3` se reemplaza por `/?page=3`.
- [ok] Una búsqueda sin resultados muestra `No encontramos productos para "x".` y "Limpiar búsqueda"; pulsarlo vuelve al catálogo completo.
- [ok] Sin filtro y sin productos se muestra el mensaje de catálogo vacío actual.
- [ok] Si una respuesta antigua llega después de una más reciente, la UI muestra la más reciente.
- [ok] Con el backend apagado se muestra el estado de error y "Reintentar" repite la misma `page` y el mismo `filter`.
- [ok] Una respuesta del backend con otra forma (p. ej. un array, o un `price` no entero) muestra el estado de error.
- [ok] Pulsar "Pagar con tarjeta" en un producto de la página 2 navega a `/checkout` y muestra su nombre y su precio.
- [ok] Recargar `/checkout` mantiene el producto elegido, leído de `localStorage['store:v2ok]`, sin pedir productos al backend.
- [ok] Un `selectedProduct` corrupto en `store:v2` no rompe la app: `/checkout` redirige a `/`.
- [ok] A 375 px de ancho, la caja de búsqueda y el paginador caben sin scroll horizontal.
- [ok] Ningún archivo en `src/domain` ni `src/application` importa `react`, `@reduxjs/toolkit`, `react-redux` ni `axios`.
- [ok] `GetProductsUseCase` devuelve `Result` y no lanza excepciones.
- [ok] `npm run lint`, `npm run build` y `npm run test:cov` (≥ 80 % global) pasan.
- [ok] `README.md` documenta el contrato de productos, la URL del catálogo, las variables y la persistencia `store:v2`.

## Decisions

- **Sí:** el dominio pasa a pesos (`Money.amount` en pesos enteros). El frontend usa la misma unidad que el backend y no hay conversiones. Los centavos se calcularán solo al llamar a la pasarela, en su spec.
- **No:** mantener `amountInCents` y multiplicar por 100 en el mapper. Frontend y backend usarían unidades distintas para el mismo dato.
- **Sí:** se elimina `InMemoryProductRepository`, `VITE_USE_MOCK_API` y las imágenes dummy. El backend ya existe; los tests siguen aislados con `createTestContainer`.
- **No:** paginar y filtrar en memoria. Duplicaría en el frontend la lógica del backend.
- **Sí:** paginador Anterior/Siguiente con "Página X de Y". Es simple y cabe bien en móvil.
- **No:** paginación numerada ni "Cargar más".
- **Sí:** búsqueda con debounce de 300 ms que vuelve a la página 1. Evita una petición por tecla y no exige un botón.
- **Sí:** la URL es la fuente de verdad de `page` y `filter`. Sobrevive al refresco, el botón Atrás funciona y el enlace se puede compartir.
- **No:** guardar `page` y `filter` solo en Redux. Se perderían al refrescar.
- **Sí:** la búsqueda usa `replace` y la navegación entre páginas usa `push`. Así el historial no se llena con cada tecla.
- **Sí:** normalizar la URL inválida o fuera de rango con `replace`. Nunca se envía al backend un `page` que daría 400.
- **Sí:** `limit` fijo en 5 sin enviarlo; se usa el valor por defecto del backend. Sin selector de tamaño.
- **Sí:** se descartan las respuestas obsoletas con `requestId` en lugar de la `condition` actual. Con búsqueda, una petición nueva debe poder lanzarse mientras otra está en curso.
- **Sí:** el checkout guarda una copia del `Product` elegido. Con paginación el producto puede no estar en la página cargada, y no hay endpoint de detalle.
- **No:** esperar a un endpoint `GET /products/:id`. Va en otra spec, junto con la revalidación de stock.
- **Sí:** subir la persistencia a `store:v2`. La forma del slice `checkout` cambia; un `store:v1` antiguo se ignora.
- **No:** borrar activamente la clave `store:v1`. Es inofensiva y añadiría código de migración.
- **Sí:** mostrar el `sku` en la tarjeta como texto secundario. La búsqueda también filtra por `sku`.
- **Sí:** `Page<T>`, `PageMeta` y `ProductQuery` en `src/domain/product.ts`. Sigue la preferencia de pocos archivos; se moverán a su propio archivo cuando otro dominio los use.
- **Sí:** `SearchBox` y `Pagination` en un solo archivo `CatalogControls.tsx`. Son piezas pequeñas que solo usa el catálogo.
- **Sí:** el caso de uso recorta el filtro y lo limita a 200 caracteres, igual que el backend. El dominio queda protegido aunque se reutilice sin la caja de búsqueda.

## Risks

| Risk | Mitigation |
| --- | --- |
| El backend cambia su contrato | `product.mapper.ts` valida la respuesta completa; cualquier desviación da `UnexpectedError` y estado de error, nunca datos corruptos en pantalla. |
| CORS bloquea las peticiones desde Vite | El backend admite `CORS_ORIGINS=http://localhost:5173`; documentado en el README. |
| Respuestas fuera de orden al escribir rápido | Debounce de 300 ms y descarte por `currentRequestId`. |
| Bucle de redirecciones al normalizar la URL | La corrección a la última página solo se aplica tras una respuesta con `totalPages > 0`, y una URL inválida se corrige antes de pedir nada. |
| La copia del producto en el checkout queda desactualizada (precio o stock) | Aceptado en esta spec; la revalidación llega con la spec de pago. |
| Sin modo mock, el desarrollo local requiere el backend | Los tests no lo necesitan (`createTestContainer`); el README explica cómo levantar el backend. |
| Cobertura < 80 % por el código nuevo de URL y debounce | Tests de página con `MemoryRouter` y fake timers para cada rama de normalización y búsqueda. |

## What is **not** in this spec

- Endpoint de detalle y revalidación de stock del producto elegido.
- Selector de tamaño de página, ordenación configurable y filtros por precio o stock.
- Paginación numerada y "Cargar más".
- Caché de páginas.
- Limpieza de la clave `store:v1`.
- Cambios en el backend.

Cada uno de estos, cuando llegue, va en su propia spec.
