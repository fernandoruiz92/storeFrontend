import type { DomainError } from '@domain/errors';
import { Result } from '@domain/result';
import type { Product, ProductRepository } from '@domain/product';

export const DUMMY_PRODUCTS: readonly Product[] = [
  {
    id: '6f1c2a4e-1b7d-4c3a-9a51-0c1e2f3a4b01',
    name: 'Audífonos inalámbricos',
    description: 'Cancelación de ruido activa y 30 horas de batería.',
    price: { amountInCents: 249_900_00, currency: 'COP' },
    stock: 12,
    imageUrl: '/images/headphones.svg',
  },
  {
    id: '6f1c2a4e-1b7d-4c3a-9a51-0c1e2f3a4b02',
    name: 'Teclado mecánico',
    description: 'Switches táctiles, distribución en español y retroiluminación.',
    price: { amountInCents: 329_000_00, currency: 'COP' },
    stock: 5,
    imageUrl: '/images/keyboard.svg',
  },
  {
    id: '6f1c2a4e-1b7d-4c3a-9a51-0c1e2f3a4b03',
    name: 'Mouse ergonómico',
    description: 'Diseño vertical, 6 botones y conexión Bluetooth.',
    price: { amountInCents: 119_900_00, currency: 'COP' },
    stock: 20,
    imageUrl: '/images/mouse.svg',
  },
  {
    id: '6f1c2a4e-1b7d-4c3a-9a51-0c1e2f3a4b04',
    name: 'Cámara web Full HD',
    description: 'Video 1080p a 30 fps con micrófono estéreo integrado.',
    price: { amountInCents: 189_500_00, currency: 'COP' },
    stock: 0,
    imageUrl: '/images/webcam.svg',
  },
];

/** ProductRepository with dummy data, used when VITE_USE_MOCK_API=true. */
export class InMemoryProductRepository implements ProductRepository {
  private readonly products: readonly Product[];
  private readonly delayMs: number;

  constructor(products: readonly Product[] = DUMMY_PRODUCTS, delayMs = 0) {
    this.products = products;
    this.delayMs = delayMs;
  }

  async findAll(): Promise<Result<Product[], DomainError>> {
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    return Result.ok(this.products.map((product) => ({ ...product, price: { ...product.price } })));
  }
}
