import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildProduct } from '../../fixtures';
import { ProductCard, ProductCardSkeleton } from '@presentation/components/ProductCard';

describe('ProductCard', () => {
  it('shows image, name, SKU, description, COP price and available units', () => {
    const product = buildProduct({
      name: 'Teclado',
      sku: 'CAM-001',
      description: 'Mecánico',
      stock: 4,
    });
    render(<ProductCard product={product} onPay={jest.fn()} />);

    const image = screen.getByRole('img', { name: 'Teclado' });
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('width', '400');
    expect(image).toHaveAttribute('height', '300');
    expect(image).toHaveAttribute('src', product.imageUrl);
    expect(screen.getByRole('heading', { name: 'Teclado' })).toBeInTheDocument();
    expect(screen.getByText('SKU: CAM-001')).toBeInTheDocument();
    expect(screen.getByText('Mecánico')).toBeInTheDocument();
    expect(screen.getByText(/\$\s150\.000/)).toBeInTheDocument();
    expect(screen.getByText('4 unidades disponibles')).toBeInTheDocument();
  });

  it('uses the singular for one unit', () => {
    render(<ProductCard product={buildProduct({ stock: 1 })} onPay={jest.fn()} />);
    expect(screen.getByText('1 unidad disponible')).toBeInTheDocument();
  });

  it('calls onPay with the product when the button is pressed', async () => {
    const onPay = jest.fn();
    const product = buildProduct();
    render(<ProductCard product={product} onPay={onPay} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pagar con tarjeta' }));
    expect(onPay).toHaveBeenCalledWith(product);
  });

  it('disables the button and shows "Agotado" when stock is 0', async () => {
    const onPay = jest.fn();
    render(<ProductCard product={buildProduct({ stock: 0 })} onPay={onPay} />);
    const button = screen.getByRole('button', { name: 'Pagar con tarjeta' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    await userEvent.click(button);
    expect(onPay).not.toHaveBeenCalled();
  });
});

describe('ProductCardSkeleton', () => {
  it('renders a placeholder hidden from assistive technology', () => {
    render(<ProductCardSkeleton />);
    expect(screen.getByTestId('product-card-skeleton')).toHaveAttribute('aria-hidden', 'true');
  });
});
