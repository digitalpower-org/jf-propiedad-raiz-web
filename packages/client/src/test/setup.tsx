import '@testing-library/jest-dom';
import { beforeEach, vi } from 'vitest';
import { reiniciarClienteAdmin } from '@/lib/admin-query-client';

// vi.mock se hoistea al inicio del archivo, así que lo compartido debe ir en vi.hoisted
const { createTranslator, setLocale } = vi.hoisted(() => {
  const translationsEs: Record<string, Record<string, string>> = {
    property: {
      gallery: 'Galería',
      details: 'Detalles',
      virtualTour: 'Tour virtual 360°',
      viewIn360: 'Ver en 360°',
      heavyLoad: 'Carga más pesada: mejor con wifi',
      panoramaLoading: 'Cargando vista 360°…',
      panoramaError: 'No se pudo cargar la vista 360°. Intente de nuevo más tarde.',
      closeTour: 'Cerrar tour 360°',
      fullscreen: 'Ver en pantalla completa',
      videos: 'Videos',
      videoN: 'Video {n}',
      pointsOfInterest: 'Puntos de interés',
      features: 'Características',
      price: 'Precio',
      area: 'Área',
      bedrooms: 'Habitaciones',
      bathrooms: 'Baños',
      parking: 'Parqueaderos',
      stratum: 'Estrato',
      age: 'Antigüedad',
      builtArea: 'Área construida',
      lotArea: 'Área lote',
      propertyTax: 'Predial',
      adminFee: 'Administración',
      finishes: 'Acabados',
      contactAgent: 'Contactar agente',
      whatsappMessage:
        'Hola, me interesa la propiedad {codigo} - {titulo}. ¿Podrían darme más información?',
      newBadge: 'Nuevo',
      New: 'Nuevo',
      Featured: 'Destacada',
    },
  };

  const translationsEn: Record<string, Record<string, string>> = {
    property: {
      gallery: 'Gallery',
      details: 'Details',
      virtualTour: '360° Virtual Tour',
      viewIn360: 'View in 360°',
      heavyLoad: 'Larger download: best on wifi',
      panoramaLoading: 'Loading 360° view…',
      panoramaError: 'The 360° view could not be loaded. Please try again later.',
      closeTour: 'Close 360° tour',
      fullscreen: 'View fullscreen',
      videos: 'Videos',
      videoN: 'Video {n}',
      pointsOfInterest: 'Points of Interest',
      features: 'Features',
      price: 'Price',
      area: 'Area',
      bedrooms: 'Bedrooms',
      bathrooms: 'Bathrooms',
      parking: 'Parking',
      stratum: 'Stratum',
      age: 'Age',
      builtArea: 'Built Area',
      lotArea: 'Lot Area',
      propertyTax: 'Property Tax',
      adminFee: 'Admin Fee',
      finishes: 'Finishes',
      contactAgent: 'Contact Agent',
      whatsappMessage:
        "Hello, I'm interested in property {codigo} - {titulo}. Could you provide more information?",
      newBadge: 'New',
      New: 'New',
      Featured: 'Featured',
    },
  };

  let currentLocale = 'es';

  const createTranslator =
    (namespace?: string) => (key: string, params?: Record<string, string>) => {
      const translations = currentLocale === 'en' ? translationsEn : translationsEs;
      const ns = translations[namespace ?? 'property'] ?? translations.property ?? {};
      let result = ns[key] ?? key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          result = result.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
        });
      }
      return result;
    };

  // Helper to set locale for tests
  const setLocale = (locale: 'es' | 'en') => {
    currentLocale = locale;
  };

  return { createTranslator, setLocale };
});

// Export setLocale for tests to use
export { setLocale };

// next-intl (client)
vi.mock('next-intl', () => ({
  useTranslations: (namespace?: string) => createTranslator(namespace),
  // La vista previa del editor (AC4.1.9) anida un proveedor con otro idioma: el traductor de
  // prueba sigue al idioma del proveedor más reciente.
  useLocale: () => 'es',
  useMessages: () => ({}),
  NextIntlClientProvider: ({ locale, children }: { locale: 'es' | 'en'; children: unknown }) => {
    setLocale(locale);
    return children;
  },
}));

// next-intl/server (server components)
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace?: string) => createTranslator(namespace),
  setRequestLocale: vi.fn(),
  getLocale: async () => 'es',
}));

// next/image
vi.mock('next/image', async () => {
  const React = await import('react');
  interface ImageProps {
    src?: string;
    alt?: string;
    className?: string;
    width?: number | string;
    height?: number | string;
    onClick?: () => void;
    onLoad?: () => void;
    onError?: () => void;
    fill?: boolean;
    sizes?: string;
    priority?: boolean;
    placeholder?: string;
    blurDataURL?: string;
    [key: string]: unknown;
  }
  const ImageComponent = (props: ImageProps) => {
    const { src, alt, className, width, height, onClick, onLoad, onError } = props;
    return React.createElement('img', {
      'data-testid': 'next-image',
      src,
      alt,
      className,
      width,
      height,
      onClick,
      onLoad,
      onError,
    });
  };
  return { default: ImageComponent };
});

// @jf/shared-types
vi.mock('@jf/shared-types', () => ({
  DerivadoImagen: {},
  Foto: {},
  VideoYouTube: {},
  Panorama: {},
  PanoramaViewer: {},
  PropertyDetail: {},
  PropertyCard: {},
  PuntoInteres: {},
  Translatable: {},
}));

// @/lib/whatsapp
vi.mock('@/lib/whatsapp', () => ({
  getWhatsAppNumber: () => '573000000000',
  buildWhatsAppUrl: ({ number, message }: { number: string; message: string }) => {
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  },
}));

// pannellum
vi.mock('pannellum', () => ({
  default: {
    viewer: vi.fn(() => ({
      destroy: vi.fn(),
    })),
  },
}));

// next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  useParams: () => ({ locale: 'es', slug: 'test-property' }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/es/propiedad/test-property',
}));

// El panel comparte un cliente de consultas (AC7.4.6): cada prueba empieza sin caché y sin
// reintentos, para que los errores se vean al primer intento.
beforeEach(() => reiniciarClienteAdmin({ queries: { retry: false } }));
