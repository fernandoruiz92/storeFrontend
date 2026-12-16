import { formatMoney } from '../format-money';
import { isAvailable, type Product } from '@domain/product';
import styles from './ProductCard.module.css';

export const PRODUCT_IMAGE_WIDTH = 400;
export const PRODUCT_IMAGE_HEIGHT = 300;

type ProductCardProps = {
  product: Product;
  onPay: (product: Product) => void;
};

function stockLabel(stock: number): string {
  if (stock === 0) return 'Agotado';
  return stock === 1 ? '1 unidad disponible' : `${stock} unidades disponibles`;
}

export function ProductCard({ product, onPay }: ProductCardProps) {
  const available = isAvailable(product);
  const titleId = `product-${product.id}-name`;

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.media}>
        <img
          className={styles.image}
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          decoding="async"
          width={PRODUCT_IMAGE_WIDTH}
          height={PRODUCT_IMAGE_HEIGHT}
        />
      </div>
      <div className={styles.body}>
        <h2 id={titleId} className={styles.name}>
          {product.name}
        </h2>
        <p className={styles.sku}>SKU: {product.sku}</p>
        <p className={styles.description}>{product.description}</p>
        <div className={styles.meta}>
          <span className={styles.price}>{formatMoney(product.price)}</span>
          <span className={available ? styles.stock : `${styles.stock} ${styles.stockOut}`}>
            {stockLabel(product.stock)}
          </span>
        </div>
        <button
          type="button"
          className={styles.button}
          disabled={!available}
          onClick={() => onPay(product)}
        >
          Pagar con tarjeta
        </button>
      </div>
    </article>
  );
}

/** Placeholder with the same footprint as ProductCard, shown while products load. */
export function ProductCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true" data-testid="product-card-skeleton">
      <div className={styles.skeletonMedia} />
      <div className={styles.body}>
        <div className={styles.skeletonTitle} />
        <div className={styles.skeletonLine} />
        <div className={styles.skeletonShort} />
        <div className={styles.skeletonButton} />
      </div>
    </div>
  );
}
