# storeFrontend

SPA de tienda en React 18 + TypeScript estricto. Muestra un catálogo de productos y prepara el flujo de pago con tarjeta.
La aplicación es mobile-first, conserva la selección del usuario al refrescar y tiene cobertura de tests superior al 80 %.

Esta versión (SPEC 01) contiene el esqueleto de arquitectura y el catálogo:

- Catálogo en `/` con estados de carga (skeleton), error con "Reintentar", vacío y con datos.
- Botón "Pagar con tarjeta" que guarda el producto elegido y navega a `/checkout`.
- `/checkout` es un placeholder que muestra el producto elegido o vuelve a `/` si no hay selección.

## Requisitos

- Node 22 (ver `.nvmrc`) y npm.

```bash
nvm use
npm install
cp .env.example .env
npm run dev
```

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
│   ├── errors.ts             DomainError, NetworkError, NotFoundError, UnexpectedError
│   ├── product.ts            Product, isAvailable, puerto ProductRepository
│   └── ports.ts              StoragePort, HttpClient
├── application/
│   └── get-products.use-case.ts
├── infrastructure/
│   ├── axios-http-client.ts
│   ├── product.mapper.ts     ProductDto + mapper
│   ├── http-product.repository.ts / in-memory-product.repository.ts
│   ├── local-storage.adapter.ts / persistence.middleware.ts
│   ├── container.ts          composition root (createContainer)
│   └── store.ts              createAppStore, RootState, AppDispatch
├── presentation/
│   ├── App.tsx               App, rutas y layout
│   ├── DependenciesContext.tsx, hooks.ts, format-money.ts
│   ├── state/                product.slice.ts (slice + thunk + selectores), checkout.slice.ts
│   ├── components/           ProductCard (+ skeleton)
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

| Error             | Código             | Cuándo                       |
| ----------------- | ------------------ | ---------------------------- |
| `NetworkError`    | `NETWORK_ERROR`    | sin respuesta, timeout o 5xx |
| `NotFoundError`   | `NOT_FOUND`        | 404                          |
| `UnexpectedError` | `UNEXPECTED_ERROR` | cualquier otro caso          |

## Inyección de dependencias

`src/infrastructure/container.ts` es el composition root. `createContainer(env)` crea los adapters y los casos de uso:

```ts
type Container = {
  useCases: { getProducts: GetProductsUseCase };
  storage: StoragePort;
};
```

Las dependencias llegan a su destino por dos vías:

1. **Thunks:** `createAppStore` pasa `container.useCases` como `extraArgument` del middleware thunk.
   `fetchProducts` llama a `extra.getProducts.execute()` sin conocer ningún adapter.
2. **Componentes:** `<DependenciesProvider value={container}>` y el hook `useDependencies()`.

En los tests, `createTestContainer()` crea un contenedor con un repositorio falso y almacenamiento en memoria.
`createAppStore({ container })` crea un store aislado por test.

### Cambiar de adapter

`VITE_USE_MOCK_API` elige el repositorio de productos:

| Valor   | Adapter                                                                                        |
| ------- | ---------------------------------------------------------------------------------------------- |
| `true`  | `InMemoryProductRepository`: 4 productos dummy, uno sin stock, con 600 ms de latencia simulada |
| `false` | `HttpProductRepository` + `AxiosHttpClient` contra `VITE_API_BASE_URL`                         |

Para añadir otro adapter, implementa el puerto (`ProductRepository`) y elígelo en `createContainer`. Nada más cambia.

### Contrato HTTP de productos

`GET {VITE_API_BASE_URL}/products` responde `200` con un array de:

```ts
type ProductDto = {
  id: string; // UUID
  name: string;
  description: string;
  priceInCents: number; // entero, centavos
  currency: 'COP';
  stock: number; // entero >= 0
  imageUrl: string;
};
```

`product.mapper.ts` valida cada elemento. Una respuesta con otra forma produce `UnexpectedError`.

## Persistencia

El estado sobrevive al refresco del navegador:

- `LocalStorageAdapter` implementa `StoragePort`. Tolera `localStorage` no disponible (modo privado) y JSON corrupto.
- `persistence.middleware.ts` guarda los slices de la lista blanca tras cada acción que los cambia.
- Clave: `store:v1`. Formato: `{ "version": 1, "state": { "checkout": { ... } } }`.
- Lista blanca: `checkout`. El slice `product` no se persiste: el stock se pide de nuevo en cada carga.
- Al arrancar, `createAppStore` rehidrata desde `StoragePort`. Un JSON inválido, otra versión o un slice con forma incorrecta se descartan. La app arranca entonces con el estado inicial.

## Variables de entorno

Copia `.env.example` a `.env`. `.env` y `.env.local` están en `.gitignore`.

| Variable               | Ejemplo                        | Descripción                                                     |
| ---------------------- | ------------------------------ | --------------------------------------------------------------- |
| `VITE_API_BASE_URL`    | `http://localhost:3000/api/v1` | URL base de la API (http o https). Obligatoria.                 |
| `VITE_USE_MOCK_API`    | `true`                         | `true` usa datos en memoria; `false`, la API HTTP. Obligatoria. |
| `VITE_HTTP_TIMEOUT_MS` | `10000`                        | Timeout HTTP en ms. Opcional, por defecto 10000.                |

`src/config/env.ts` es el único archivo que lee `import.meta.env`. Valida los valores con `parseEnv` y falla al arrancar si alguno no es válido.
Jest no entiende `import.meta`, así que `jest.config.ts` sustituye ese módulo por `src/config/env.mock.ts`.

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

Resultado de `npm run test:cov` (21 suites, 118 tests):

| Métrica    | Cobertura |
| ---------- | --------- |
| Sentencias | 99.45 %   |
| Ramas      | 100 %     |
| Funciones  | 100 %     |
| Líneas     | 100 %     |

Quedan fuera de la medición `main.tsx`, `src/config/env.ts` (solo lee `import.meta.env`), los helpers de `src/test` y los archivos que solo declaran tipos (puertos y DTO).

## Diseño

- Mobile-first con referencia iPhone SE (375 px): catálogo de una columna y sin scroll horizontal.
- La rejilla pasa a 2 columnas desde 600 px, a 3 desde 960 px y a 4 desde 1200 px.
- Tokens de color, tipografía, espaciado y radios en `src/presentation/styles/tokens.css`.
- Las imágenes usan `loading="lazy"`, `width` y `height` explícitos, `aspect-ratio` y `object-fit: cover`.
