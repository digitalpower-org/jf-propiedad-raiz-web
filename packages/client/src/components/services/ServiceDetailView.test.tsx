import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ServiceDetailView } from '@/components/services/ServiceDetailView';
import type { ServiceDetail } from '@/server/services';

vi.mock('next-intl', () => ({
  useTranslations: (ns: string) => (clave: string, params?: Record<string, string>) =>
    `${ns}.${clave}${params ? JSON.stringify(params) : ''}`,
}));
vi.mock('@/components/catalog/PropertyGallery', () => ({
  PropertyGallery: ({ fotos }: { fotos: unknown[] }) => (
    <div data-testid="galeria">{fotos.length}</div>
  ),
}));

const servicio = (over: Partial<ServiceDetail> = {}): ServiceDetail => ({
  slug: 'asesoria-legal',
  orden: 1,
  titulo: { es: 'Asesoría Legal', en: 'Legal Advisory' },
  resumen: { es: 'Resumen en español', en: 'Summary in English' },
  cuerpo: { es: 'Primer párrafo.\n\nSegundo párrafo.', en: 'First.\n\nSecond.' },
  fotos: [],
  ...over,
});

afterEach(cleanup);

describe('ServiceDetailView (AC5.1.2)', () => {
  it('muestra título, resumen y el cuerpo en párrafos', () => {
    render(<ServiceDetailView servicio={servicio()} locale="es" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Asesoría Legal' })).toBeInTheDocument();
    expect(screen.getByText('Resumen en español')).toBeInTheDocument();
    expect(screen.getByText('Primer párrafo.')).toBeInTheDocument();
    expect(screen.getByText('Segundo párrafo.')).toBeInTheDocument();
  });

  it('en inglés usa el texto en inglés y cae al español si falta', () => {
    render(
      <ServiceDetailView servicio={servicio({ resumen: { es: 'Solo español' } })} locale="en" />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Legal Advisory' })).toBeInTheDocument();
    expect(screen.getByText('Solo español')).toBeInTheDocument();
    expect(screen.getByText('First.')).toBeInTheDocument();
  });

  it('el botón de WhatsApp lleva el título del servicio en el mensaje', () => {
    render(<ServiceDetailView servicio={servicio()} locale="es" />);
    const enlace = screen.getByRole('link', { name: /services\.quoteWhatsapp/ });
    const url = new URL(enlace.getAttribute('href') ?? '');
    expect(url.hostname).toBe('wa.me');
    expect(url.searchParams.get('text')).toContain('Asesoría Legal');
    expect(enlace).toHaveAttribute('target', '_blank');
  });

  it('vuelve al índice de servicios', () => {
    render(<ServiceDetailView servicio={servicio()} locale="en" />);
    expect(screen.getByRole('link', { name: /nav\.services/ })).toHaveAttribute(
      'href',
      '/en/services',
    );
  });

  it('muestra la galería solo si hay fotos', () => {
    const { rerender } = render(<ServiceDetailView servicio={servicio()} locale="es" />);
    expect(screen.queryByTestId('galeria')).toBeNull();
    const foto = { derivados: [], alt: { es: 'x' } } as unknown as NonNullable<
      ServiceDetail['fotos']
    >[number];
    rerender(<ServiceDetailView servicio={servicio({ fotos: [foto] })} locale="es" />);
    expect(screen.getByTestId('galeria')).toHaveTextContent('1');
  });

  it('no tiene formulario de cotización (AC5.1.4)', () => {
    const { container } = render(<ServiceDetailView servicio={servicio()} locale="es" />);
    expect(container.querySelector('form, input, textarea, select')).toBeNull();
  });
});
