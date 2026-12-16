# SPEC 01 — Esqueleto del frontend React con arquitectura limpia, Redux e inyección de dependencias

> **Status:** Implementado
> **Depends on:** —
> **Date:** 2026-12-16
> **Objective:** Crear el proyecto `storeFrontend` en React + TypeScript con capas `domain`, `application`, `infrastructure` y `presentation` globales, un contenedor de inyección de dependencias manual, Redux Toolkit con persistencia en localStorage y la página de catálogo de productos como módulo de referencia.

## Por qué existe esta spec

La prueba exige una SPA en React con Redux, mobile-first, resiliente ante refresco y con cobertura >80% usando Jest.
El flujo completo tiene cinco pantallas y varios dominios (producto, tarjeta, entrega, resumen, resultado).
Si cada pantalla decide por su cuenta dónde viven las reglas, cómo se inyectan los adapters y cómo se persiste el estado, el código quedará inconsistente.
Esta spec fija una sola vez la estructura y las piezas compartidas, y las demuestra con el módulo `product`, que recorre todas las capas.
La dependencia del backend se resuelve con inyección: un adapter HTTP real y un adapter en memoria intercambiables por variable de entorno.

## Scope

**In:**

- Proyecto Vite en `C:\personal\storeFrontend` con Node 22, npm, React 18, TypeScript estricto, ESLint y Prettier.
- Repositorio git propio con `.gitignore` (incluye `.env` y `.env.local`) y `.nvmrc`.
- Cuatro carpetas globales `src/{domain,application,infrastructure,presentation}`, sin carpetas por módulo, agrupando en un archivo las piezas pequeñas relacionadas. La configuración global va fuera de las capas: `src/config` (env tipado) y en la raíz `.env*` y configs de herramientas.
- Path aliases `@domain/*`, `@application/*`, `@infrastructure/*`, `@presentation/*`, `@config/*` en `tsconfig.app.json`, Vite y Jest.
- Tipo `Result<T, E>` propio para ROP en `src/domain/result.ts`.
- Errores de dominio tipados del frontend: `NetworkError`, `NotFoundError`, `UnexpectedError`.
- Configuración tipada en `src/config/env.ts`, único archivo que lee `import.meta.env`.
- `.env.example` con todas las variables.
- Cliente HTTP: puerto `HttpClient` y adapter `AxiosHttpClient` con base URL, timeout y mapeo de errores a `DomainError`.
- Persistencia: puerto `StoragePort`, adapter `LocalStorageAdapter`, middleware de guardado y rehidratación con clave versionada y lista blanca de slices.
- Contenedor DI manual en `src/infrastructure/container.ts` (composition root).
- Entrega de dependencias: casos de uso a los thunks vía `extraArgument` de Redux y a los componentes vía `DependenciesContext`.
- Store Redux Toolkit creado por fábrica `createAppStore` para poder inyectar dependencias en tests.
- React Router con rutas `/` (catálogo) y `/checkout` (placeholder).
- Módulo `product` completo:
  - `domain`: entidad `Product` y puerto `ProductRepository`.
  - `application`: `GetProductsUseCase`.
  - `infrastructure`: `HttpProductRepository` contra `GET /api/v1/products` e `InMemoryProductRepository` con productos dummy.
  - `presentation`: slice, thunk, selectores, `ProductListPage`, `ProductCard` (con `ProductCardSkeleton` en el mismo archivo).
- Estados de la página de catálogo: cargando (skeleton), error con botón "Reintentar", vacío y con datos.
- Botón "Pagar con tarjeta" en cada producto: deshabilitado si `stock === 0`; al pulsar guarda `selectedProductId` en Redux y navega a `/checkout`.
- Slice mínimo `checkout` con solo `selectedProductId`, persistido en localStorage.
- Página `/checkout` placeholder que muestra el nombre del producto seleccionado o vuelve a `/` si no hay selección.
- Estilos con CSS Modules, tokens en variables CSS, flexbox/grid y diseño mobile-first (referencia iPhone SE, 375 px de ancho).
- Imágenes con `loading="lazy"`, `width`/`height` explícitos y `object-fit` para no romper el layout.
- Jest + React Testing Library con umbral de cobertura global del 80%.
- `README.md` con estructura de capas, explicación de la DI, variables y comandos.

**Out of scope (for future specs):**

- Modal de tarjeta de crédito, validación, detección VISA/MasterCard y datos de entrega.
- Resumen de pago con backdrop, tarifa base y tarifa de envío.
- Tokenización de tarjeta y llamadas a la API de la pasarela de pagos.
- Pantalla de estado final y actualización de stock tras el pago.
- Cifrado u ofuscación de datos sensibles en localStorage (llega con la spec de checkout, que es la que los introduce).
- Endpoint `GET /api/v1/products` en el backend (va en la spec de productos de `storeBackend`).
- Despliegue en AWS (S3/CloudFront), IaC, cabeceras de seguridad del hosting y CI.
- Dockerfile del frontend.

## Data model

Contrato HTTP que consume `HttpProductRepository` (el backend debe respetarlo en su spec de productos):

```ts
// GET /api/v1/products -> 200
type ProductDto = {
  id: string;            // UUID
  name: string;
  description: string;
  priceInCents: number;  // entero, centavos
  currency: 'COP';
  stock: number;         // entero >= 0
  imageUrl: string;
};
// Respuesta: ProductDto[]
```

Dominio:

```ts
// src/domain/product.ts
type Product = {
  id: string;
  name: string;
  description: string;
  price: { amountInCents: number; currency: 'COP' };
  stock: number;
  imageUrl: string;
};
// helper puro: isAvailable(product) => product.stock > 0

// src/domain/product.ts (mismo archivo)
interface ProductRepository {
  findAll(): Promise<Result<Product[], DomainError>>;
}
```

Compartido:

```ts
// src/domain/result.ts
type Result<T, E extends DomainError = DomainError> = Ok<T> | Fail<E>;
// API: Result.ok, Result.fail, isOk, isFail, map, flatMap (sync y async), mapError, match

// src/domain/errors.ts
abstract class DomainError { code: string; message: string; }
class NetworkError extends DomainError {}    // sin respuesta, timeout o 5xx
class NotFoundError extends DomainError {}   // 404
class UnexpectedError extends DomainError {} // cualquier otro caso

// src/domain/ports.ts
interface HttpClient { get<T>(path: string): Promise<Result<T, DomainError>>; }

// src/domain/ports.ts
interface StoragePort {
  load<T>(key: string): T | undefined;
  save<T>(key: string, value: T): void;
  remove(key: string): void;
}
```

Contenedor DI:

```ts
// src/infrastructure/container.ts
type Container = {
  useCases: { getProducts: GetProductsUseCase };
  storage: StoragePort;
};
// createContainer(env: AppEnv): Container
// env.useMockApi === true  -> InMemoryProductRepository
// env.useMockApi === false -> HttpProductRepository(new AxiosHttpClient(...))

// Redux: configureStore({ middleware: gDM({ thunk: { extraArgument: container.useCases } }) })
// React: <DependenciesProvider value={container}> + useDependencies()
```

Estado Redux:

```ts
type RootState = {
  product: {
    items: Product[];
    status: 'idle' | 'loading' | 'succeeded' | 'failed';
    error: { code: string; message: string } | null;
  };
  checkout: {
    selectedProductId: string | null;
  };
};
```

Persistencia:

- Clave: `store:v1`.
- Lista blanca: `['checkout']`. El slice `product` no se persiste; se vuelve a pedir al cargar.
- Si el JSON guardado es inválido o la versión no coincide, se descarta y se arranca con el estado inicial.

Variables de entorno (`.env.example`):

```
VITE_API_BASE_URL=http://localhost:3000/api/v1
VITE_USE_MOCK_API=true
VITE_HTTP_TIMEOUT_MS=10000
```

Estructura de carpetas objetivo:

```
storeFrontend/
├── src/
│   ├── main.tsx
│   ├── config/                 // fuera de las capas: env tipado
│   │   ├── env.ts
│   │   └── app-env.ts
│   ├── domain/
│   │   ├── result.ts
│   │   ├── errors.ts           // DomainError + NetworkError, NotFoundError, UnexpectedError
│   │   ├── product.ts          // Product, isAvailable, ProductRepository
│   │   └── ports.ts            // StoragePort, HttpClient
│   ├── application/
│   │   └── get-products.use-case.ts
│   ├── infrastructure/
│   │   ├── axios-http-client.ts
│   │   ├── product.mapper.ts   // ProductDto + mapper
│   │   ├── http-product.repository.ts
│   │   ├── in-memory-product.repository.ts
│   │   ├── local-storage.adapter.ts
│   │   ├── persistence.middleware.ts
│   │   ├── container.ts        // composition root
│   │   └── store.ts            // createAppStore, RootState, AppDispatch
│   ├── presentation/
│   │   ├── App.tsx             // App + rutas + layout
│   │   ├── DependenciesContext.tsx
│   │   ├── hooks.ts            // useAppDispatch, useAppSelector
│   │   ├── format-money.ts
│   │   ├── state/
│   │   │   ├── product.slice.ts   // slice + fetchProducts + selectores
│   │   │   └── checkout.slice.ts
│   │   ├── components/
│   │   │   ├── ProductCard.tsx    // ProductCard + ProductCardSkeleton
│   │   │   └── ProductCard.module.css
│   │   ├── pages/
│   │   │   ├── ProductListPage.tsx
│   │   │   └── CheckoutPage.tsx
│   │   └── styles/
│   │       ├── tokens.css
│   │       └── global.css
│   └── test/
│       └── render-with-providers.tsx
├── public/images/
├── specs/
├── .env.example
├── .nvmrc
├── jest.config.ts
├── vite.config.ts
└── README.md
```

Convenciones:

- `domain` no importa React, Redux, axios ni nada de `infrastructure` o `presentation`.
- `application` depende solo de `domain` y de puertos.
- `infrastructure` implementa puertos y convierte DTO a entidades con mappers.
- `presentation` contiene React, Redux (slices, thunks, selectores) y CSS. Nunca importa `infrastructure`.
- Solo `src/infrastructure/container.ts` instancia adapters y casos de uso.
- Los casos de uso devuelven `Result` y nunca lanzan errores de negocio.
- Los thunks traducen `Result` a `fulfilled` o `rejectWithValue({ code, message })`.
- Los tests unitarios viven en `src/test/`, replicando la estructura de capas: `*.test.ts` / `*.test.tsx`.

## Implementation plan

1. Crear el proyecto con `npm create vite@latest storeFrontend -- --template react-ts` en `C:\personal`. Borrar el contenido de ejemplo. Añadir `.nvmrc` con `22`. Ejecutar `git init` con `.gitignore` que incluya `.env` y `.env.local`. Verificar: `npm run dev` arranca.
2. Activar `strict` en `tsconfig`, configurar ESLint + Prettier y los path aliases en `tsconfig.json` y `vite.config.ts`. Verificar: `npm run build` y `npm run lint` pasan.
3. Configurar Jest con `jsdom`, `@swc/jest` o `ts-jest`, React Testing Library, `identity-obj-proxy` para CSS Modules y los mismos aliases en `moduleNameMapper`. `coverageThreshold.global` en 80 y `collectCoverageFrom` excluyendo `main.tsx`, `*.d.ts` y archivos solo de tipos. Añadir un test trivial. Verificar: `npm test` pasa.
4. Crear `src/config/env.ts` que lee y valida `import.meta.env` y exporta `AppEnv`. En Jest, mapear este módulo a un mock. Crear `.env.example`. Tests de la validación.
5. Crear `src/domain/result.ts` y `src/domain/errors.ts` con sus tests (ok, fail, map, flatMap sync y async, mapError, match).
6. Crear el puerto `HttpClient` y `AxiosHttpClient` con base URL y timeout desde `AppEnv`. Mapear: sin respuesta o timeout a `NetworkError`, 404 a `NotFoundError`, 5xx a `NetworkError`, resto a `UnexpectedError`. Tests con axios mockeado.
7. Crear `StoragePort`, `LocalStorageAdapter` (tolera `localStorage` no disponible y JSON inválido) y `persistence.middleware.ts` con clave `store:v1` y lista blanca. Tests de guardado, carga, JSON corrupto y versión distinta.
8. Crear el dominio de `product`: `Product`, `isAvailable` y `ProductRepository`. Crear `GetProductsUseCase` que devuelve `Result<Product[], DomainError>`. Tests del caso de uso con repositorio mock.
9. Crear `product.mapper.ts` (DTO + mapper), `HttpProductRepository` (usa `HttpClient`) e `InMemoryProductRepository` con al menos 4 productos dummy, uno con `stock: 0`. Tests de ambos adapters y del mapper.
10. Crear `src/infrastructure/container.ts` con `createContainer(env)` y `DependenciesContext.tsx` con `DependenciesProvider` y `useDependencies`. Tests: con `useMockApi` true devuelve el adapter en memoria; con false, el HTTP.
11. Crear `src/infrastructure/store.ts` con `createAppStore({ container, preloadedState? })`, slices `product` y `checkout`, `extraArgument` con los casos de uso, middleware de persistencia y rehidratación desde `StoragePort`. Crear `hooks.ts`. Crear `product.slice.ts` (slice, `fetchProducts` y selectores) y `checkout.slice.ts` (`selectProduct`, `clearSelection`). Tests de reducers, thunk (éxito y fallo) y selectores.
12. Crear `src/test/render-with-providers.tsx` que monta store, `DependenciesProvider` y router con un contenedor de test.
13. Crear `tokens.css` y `global.css` (reset, tipografía, colores, espaciado, breakpoints mobile-first). Crear `ProductCard`, `ProductCardSkeleton` y `format-money.ts` (`Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' })`). Tests de los componentes y del formateo.
14. Crear `ProductListPage` con los cuatro estados (cargando, error con "Reintentar", vacío, datos) en grid de 1 columna en móvil y más columnas en pantallas anchas. Crear `CheckoutPage`. Configurar `App.tsx` (rutas y layout) y `main.tsx`. Tests de página: cada estado, reintento, botón deshabilitado sin stock, navegación a `/checkout` y redirección a `/` sin selección.
15. Escribir `README.md`: descripción, requisitos, capas y reglas de dependencia, explicación del contenedor DI y cómo cambiar de adapter, persistencia, variables, comandos (`dev`, `build`, `lint`, `test`, `test:cov`) y resultados de cobertura.

## Acceptance criteria

- [ ] `C:\personal\storeFrontend` es un repositorio git y `.env` está en `.gitignore`.
- [ ] Ningún archivo, nombre de paquete ni texto del repo contiene la palabra del nombre de la empresa de la prueba.
- [ ] `npm run build` termina sin errores con `strict: true`.
- [ ] `npm run lint` termina sin errores.
- [ ] `npm run test:cov` pasa y la cobertura global es ≥ 80% en líneas, ramas, funciones y sentencias.
- [ ] Ningún archivo en `src/domain` ni `src/application` importa `react`, `@reduxjs/toolkit`, `react-redux` ni `axios`.
- [ ] Ningún archivo en `src/presentation` importa valores desde `infrastructure` (solo tipos como `RootState` y `Container`).
- [ ] Solo `src/infrastructure/container.ts` contiene `new HttpProductRepository`, `new InMemoryProductRepository`, `new AxiosHttpClient` y `new LocalStorageAdapter` fuera de los tests.
- [ ] Solo `src/config/env.ts` lee `import.meta.env`.
- [ ] `GetProductsUseCase` devuelve `Result` y no lanza excepciones.
- [ ] Con `VITE_USE_MOCK_API=true`, `npm run dev` muestra en `/` el catálogo dummy sin backend.
- [ ] Con `VITE_USE_MOCK_API=false` y el backend apagado, `/` muestra el estado de error y "Reintentar" vuelve a lanzar la petición.
- [ ] Mientras carga, `/` muestra skeletons en lugar de tarjetas.
- [ ] Con una lista vacía, `/` muestra el mensaje de catálogo vacío.
- [ ] Cada tarjeta muestra imagen, nombre, descripción, precio en formato COP y unidades disponibles.
- [ ] El botón "Pagar con tarjeta" está deshabilitado en el producto con `stock: 0`.
- [ ] Pulsar "Pagar con tarjeta" navega a `/checkout` y muestra el nombre del producto elegido.
- [ ] Recargar el navegador en `/checkout` mantiene el producto elegido (leído de `store:v1`).
- [ ] Abrir `/checkout` sin selección redirige a `/`.
- [ ] Un valor corrupto en `localStorage['store:v1']` no rompe la app: arranca con el estado inicial.
- [ ] A 375 px de ancho no hay scroll horizontal y el catálogo es de una columna.
- [ ] Las imágenes tienen `loading="lazy"`, `width` y `height` y no desbordan su tarjeta.
- [ ] `README.md` documenta capas, DI, persistencia, variables, comandos y cobertura.

## Decisions

- **Sí:** SPEC 01 solo esqueleto + catálogo. Checkout, resumen y estado final van en specs separadas para mantener cada una pequeña y verificable.
- **No:** flujo completo de 5 pantallas en una spec. Toca demasiados dominios.
- **Sí:** repo separado `C:\personal\storeFrontend` con su propia numeración de specs. Despliegue y ciclo de vida independientes del backend.
- **No:** monorepo dentro de `storeBackend`. Mezcla toolchains de Nest y Vite.
- **Sí:** Vite + React 18 + TypeScript estricto + Redux Toolkit + React Router. TypeScript hace reales los puertos como interfaces.
- **No:** Create React App. Está deprecado.
- **Sí:** Jest + React Testing Library. La prueba pide Jest explícitamente.
- **No:** Vitest. Encaja mejor con Vite, pero incumple el requisito literal.
- **Sí:** cuatro capas globales (`domain`, `application`, `infrastructure`, `presentation`) y archivos pequeños agrupados. Menos carpetas y archivos; el dominio sigue libre de React y Redux. `container.ts` y `store.ts` viven en `infrastructure` como composition root.
- **No:** capas por módulo (`src/modules/<modulo>/...`) ni carpeta `shared`. Demasiados archivos y carpetas para el tamaño del proyecto.
- **Sí:** Redux (slices, thunks, selectores) en `presentation`. Redux es un detalle de UI; los casos de uso quedan en TypeScript puro y testeables sin store.
- **Sí:** contenedor DI manual en `src/infrastructure/container.ts`. Sin dependencias, explícito y fácil de sustituir en tests.
- **No:** InversifyJS ni tsyringe. Requieren decoradores y `reflect-metadata` sin aportar nada a este tamaño.
- **Sí:** casos de uso a los thunks vía `extraArgument` y a los componentes vía `DependenciesContext`. Los thunks no importan adapters.
- **Sí:** `createAppStore` como fábrica. Cada test crea su store con un contenedor falso.
- **Sí:** adapters HTTP y en memoria seleccionados con `VITE_USE_MOCK_API`. Permite avanzar sin el endpoint del backend y demuestra la DI.
- **Sí:** contrato `GET /api/v1/products` definido aquí. La spec de productos del backend debe respetarlo.
- **Sí:** axios detrás del puerto `HttpClient`. Elegido por el usuario; el puerto evita que axios se filtre fuera de `infrastructure`.
- **No:** RTK Query. Saltaría los casos de uso y metería infraestructura en Redux.
- **Sí:** `Result<T, E>` propio, copia del backend. ROP coherente en ambos lados.
- **Sí:** `priceInCents` entero en COP. Evita errores de coma flotante y coincide con el `amount_in_cents` de la pasarela.
- **Sí:** persistencia propia (`StoragePort` + middleware) con clave `store:v1` y lista blanca `['checkout']`. Control total sobre qué se guarda; preparada para cifrar en la spec de checkout.
- **No:** `redux-persist`. Dependencia extra y menos control sobre datos sensibles.
- **No:** persistir el slice `product`. El stock debe ser fresco en cada carga.
- **Sí:** slice `checkout` mínimo con `selectedProductId`. Permite probar la persistencia de punta a punta sin adelantar la spec de checkout.
- **Sí:** CSS Modules + variables CSS, mobile-first, flexbox/grid. Sin dependencias y suma al bonus de CSS.
- **No:** Tailwind ni MUI. Demuestran menos CSS propio; MUI además pesa más.
- **Sí:** configuración global fuera de las capas (`src/config`, `.env*` y configs en la raíz). `import.meta.env` solo en `src/config/env.ts`. Jest no entiende `import.meta`; aislarlo permite mockearlo.
- **No:** despliegue en esta spec. Va en su propia spec junto con cabeceras de seguridad del hosting.

## Risks

| Risk | Mitigation |
| --- | --- |
| Jest no soporta `import.meta.env` de Vite | Solo `src/config/env.ts` lo lee; Jest lo sustituye vía `moduleNameMapper`. |
| CSS Modules rompen los tests | `identity-obj-proxy` en `moduleNameMapper` para `\.module\.css$`. |
| El backend implementa un contrato de producto distinto | Contrato fijado en esta spec; `product.mapper.ts` aísla el cambio en un solo archivo. |
| `localStorage` no disponible (modo privado) o JSON corrupto | `LocalStorageAdapter` captura errores y devuelve `undefined`; la app arranca con estado inicial. |
| Cambio futuro del esquema persistido | Clave versionada `store:v1`; una versión distinta se descarta. |
| Imágenes lentas o que desbordan | `loading="lazy"`, dimensiones explícitas, `object-fit: cover` y tamaño máximo en tokens. |
| Cobertura < 80% por archivos de arranque | `collectCoverageFrom` excluye `main.tsx` y archivos solo de tipos; la lógica vive en módulos testeables. |

## What is **not** in this spec

- Modal de tarjeta, validación, logos VISA/MasterCard y datos de entrega.
- Resumen de pago con backdrop y tarifas.
- Integración con la pasarela de pagos y tokenización.
- Pantalla de estado final y actualización de stock.
- Cifrado de datos sensibles en localStorage.
- Endpoint de productos en el backend.
- Despliegue en AWS, IaC, CI y Dockerfile.

Cada uno de estos, cuando llegue, va en su propia spec.
