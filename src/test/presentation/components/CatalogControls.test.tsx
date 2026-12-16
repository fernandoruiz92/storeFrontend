import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination, SearchBox } from '@presentation/components/CatalogControls';

describe('SearchBox', () => {
  it('renders an accessible search input limited to 200 characters', () => {
    render(<SearchBox value="" onChange={jest.fn()} />);
    const input = screen.getByRole('searchbox', { name: 'Buscar productos' });
    expect(input).toHaveAttribute('type', 'search');
    expect(input).toHaveAttribute('placeholder', 'Buscar por nombre, SKU o descripción');
    expect(input).toHaveAttribute('maxLength', '200');
  });

  it('shows the value and reports changes', () => {
    const onChange = jest.fn();
    render(<SearchBox value="cam" onChange={onChange} />);
    const input = screen.getByRole('searchbox', { name: 'Buscar productos' });
    expect(input).toHaveValue('cam');
    fireEvent.change(input, { target: { value: 'camisa' } });
    expect(onChange).toHaveBeenCalledWith('camisa');
  });
});

describe('Pagination', () => {
  const renderPagination = (page: number, totalPages: number) => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    render(
      <Pagination page={page} totalPages={totalPages} onPrevious={onPrevious} onNext={onNext} />,
    );
    return { onPrevious, onNext };
  };

  it.each([0, 1])('is not rendered when totalPages is %p', (totalPages) => {
    renderPagination(1, totalPages);
    expect(screen.queryByRole('navigation', { name: 'Paginación' })).not.toBeInTheDocument();
  });

  it('shows "Página X de Y" and both buttons on a middle page', async () => {
    const { onPrevious, onNext } = renderPagination(2, 3);
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await userEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('disables "Anterior" on the first page', () => {
    renderPagination(1, 3);
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();
  });

  it('disables "Siguiente" on the last page', () => {
    renderPagination(3, 3);
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });
});
