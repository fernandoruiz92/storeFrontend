import {
  isProductDto,
  isProductPageDto,
  type ProductDto,
  type ProductPageDto,
  toProduct,
  toProductPage,
} from '@infrastructure/product.mapper';

const dto: ProductDto = {
  id: 'a1',
  sku: 'CAM-001',
  name: 'Name',
  description: 'Desc',
  price: 89_900,
  stock: 3,
  imageUrl: 'https://cdn.test/a.jpg',
};

const pageDto: ProductPageDto = {
  items: [dto],
  meta: { page: 2, limit: 5, totalItems: 6, totalPages: 2 },
};

describe('product mapper', () => {
  it('maps a DTO to the domain entity with the price in pesos', () => {
    expect(toProduct(dto)).toEqual({
      id: 'a1',
      sku: 'CAM-001',
      name: 'Name',
      description: 'Desc',
      price: { amount: 89_900, currency: 'COP' },
      stock: 3,
      imageUrl: 'https://cdn.test/a.jpg',
    });
  });

  it('maps a page DTO to a domain page', () => {
    expect(toProductPage(pageDto)).toEqual({
      items: [toProduct(dto)],
      meta: { page: 2, limit: 5, totalItems: 6, totalPages: 2 },
    });
  });

  it('accepts a valid DTO', () => {
    expect(isProductDto(dto)).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'x'],
    ['empty id', { ...dto, id: '' }],
    ['missing sku', { ...dto, sku: undefined }],
    ['empty sku', { ...dto, sku: '' }],
    ['missing name', { ...dto, name: undefined }],
    ['non string description', { ...dto, description: 1 }],
    ['decimal price', { ...dto, price: 10.5 }],
    ['zero price', { ...dto, price: 0 }],
    ['string price', { ...dto, price: '100' }],
    ['negative stock', { ...dto, stock: -1 }],
    ['missing image', { ...dto, imageUrl: '' }],
  ])('rejects a DTO with %s', (_label, value) => {
    expect(isProductDto(value)).toBe(false);
  });

  it('accepts a valid page DTO, also an empty one', () => {
    expect(isProductPageDto(pageDto)).toBe(true);
    expect(
      isProductPageDto({ items: [], meta: { page: 1, limit: 5, totalItems: 0, totalPages: 0 } }),
    ).toBe(true);
  });

  it.each([
    ['null', null],
    ['an array', [dto]],
    ['items not an array', { ...pageDto, items: {} }],
    ['an invalid item', { ...pageDto, items: [{ ...dto, price: 1.5 }] }],
    ['missing meta', { items: [] }],
    ['page 0', { ...pageDto, meta: { ...pageDto.meta, page: 0 } }],
    ['limit 0', { ...pageDto, meta: { ...pageDto.meta, limit: 0 } }],
    ['negative totalItems', { ...pageDto, meta: { ...pageDto.meta, totalItems: -1 } }],
    ['decimal totalPages', { ...pageDto, meta: { ...pageDto.meta, totalPages: 1.5 } }],
  ])('rejects a page DTO with %s', (_label, value) => {
    expect(isProductPageDto(value)).toBe(false);
  });
});
