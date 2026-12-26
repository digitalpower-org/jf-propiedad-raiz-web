import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Footer from '@/components/Footer';

vi.mock('next-intl', () => ({
  useTranslations: () => (clave: string) =>
    ({
      'footer.contact': 'Contacto',
      'footer.email': 'info@jfpropiedadraiz.com',
      'footer.location': 'San Antonio de Pereira, Rionegro (Antioquia)',
      'footer.social': 'Redes sociales',
      'footer.whatsappCta': 'Hablemos por WhatsApp',
    })[clave] ?? clave,
}));

vi.mock('@/components/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }));

vi.mock('@/lib/whatsapp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/whatsapp')>()),
  getWhatsAppNumber: () => '573024679380',
}));

describe('Footer', () => {
  it('reúne teléfono, correo, ubicación y el CTA de WhatsApp en Contacto', () => {
    render(<Footer locale="es" />);
    expect(screen.queryByRole('heading', { name: 'WhatsApp' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+57 302 467 9380' })).toHaveAttribute(
      'href',
      'tel:+573024679380',
    );
    expect(screen.getByRole('link', { name: 'info@jfpropiedadraiz.com' })).toHaveAttribute(
      'href',
      'mailto:info@jfpropiedadraiz.com',
    );
    expect(screen.getByText('San Antonio de Pereira, Rionegro (Antioquia)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hablemos por WhatsApp/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^https:\/\/wa\.me\/573024679380/),
    );
  });

  it.each(['es', 'en'] as const)('lleva al panel desde el pie en %s (AC1.5.9)', (locale) => {
    render(<Footer locale={locale} />);
    const enlace = screen.getByRole('link', { name: 'nav.login' });
    expect(enlace).toHaveAttribute('href', `/${locale}/admin`);
    expect(enlace).toHaveAttribute('rel', 'nofollow');
  });

  it('enlaza las redes sociales en pestaña nueva', () => {
    render(<Footer locale="es" />);
    const redes = within(screen.getByRole('list', { name: 'Redes sociales' }));
    const enlaces = redes.getAllByRole('link');
    expect(enlaces.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Facebook',
      'Instagram',
      'YouTube',
    ]);
    for (const a of enlaces) {
      expect(a).toHaveAttribute('target', '_blank');
      expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(enlaces[2]).toHaveAttribute(
      'href',
      'https://www.youtube.com/@jfpropiedadraizinmobiliari9471',
    );
  });
});
