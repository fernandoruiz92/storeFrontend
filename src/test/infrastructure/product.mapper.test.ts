import { isProductDto, type ProductDto, toProduct } from '@infrastructure/product.mapper';

const dto: ProductDto = {
  id: 'a1',
  name: 'Name',
  description: 'Desc',
  priceInCents: 12_000_00,
  currency: 'COP',
  stock: 3,
  imageUrl: '/images/a.svg',
};

describe('product mapper', () => {
  it('maps a DTO to the domain entity', () => {
    expect(toProduct(dto)).toEqual({
      id: 'a1',
      name: 'Name',
      description: 'Desc',
      price: { amountInCents: 1_200_000, currency: 'COP' },
      stock: 3,
      imageUrl: '/images/a.svg',
    });
  });

  it('accepts a valid DTO', () => {
    expect(isProductDto(dto)).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['empty id', { ...dto, id: '' }],
    ['missing name', { ...dto, name: undefined }],
    ['non string description', { ...dto, description: 1 }],
    ['decimal price', { ...dto, priceInCents: 10.5 }],
    ['negative stock', { ...dto, stock: -1 }],
    ['other currency', { ...dto, currency: 'USD' }],
    ['missing image', { ...dto, imageUrl: '' }],
  ])('rejects %s', (_label, value) => {
    expect(isProductDto(value)).toBe(false);
  });
});
