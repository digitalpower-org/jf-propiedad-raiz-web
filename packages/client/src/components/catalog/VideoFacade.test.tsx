import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VideoFacade } from './VideoFacade';

const mockVideos = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://youtu.be/abc123',
  'https://www.youtube.com/embed/xyz789',
  'https://www.youtube.com/shorts/shortVid123',
];

describe('VideoFacade', () => {
  it('renderiza título de sección', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    expect(screen.getByText('Videos')).toBeInTheDocument();
  });

  it('renderiza una card por video', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(4);
  });

  it('renderiza thumbnails con imagen de YouTube', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    const images = screen.getAllByAltText(/Video \d+/);
    expect(images).toHaveLength(4);
    // hqdefault existe en todos los videos (maxresdefault solo en los HD).
    images.forEach((img) => {
      const src = img.getAttribute('src');
      expect(src).toMatch(/^https:\/\/i\.ytimg\.com\/vi\/[^/]+\/hqdefault\.jpg$/);
    });
    expect(images[3]).toHaveAttribute('src', 'https://i.ytimg.com/vi/shortVid123/hqdefault.jpg');
  });

  it('no renderiza nada si array vacío', () => {
    render(<VideoFacade videos={[]} locale="es" />);
    expect(screen.queryByText('Videos')).not.toBeInTheDocument();
  });

  it('abre modal al hacer click en play', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    const playButtons = screen.getAllByRole('button', { name: /Video \d+/ });
    fireEvent.click(playButtons[0]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTitle('Video 1')).toBeInTheDocument();
  });

  it('cierra modal al hacer click en cerrar', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    const playButtons = screen.getAllByRole('button', { name: /Video \d+/ });
    fireEvent.click(playButtons[0]);
    fireEvent.click(screen.getByLabelText(/cerrar video|close video/i));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cierra modal al hacer click en overlay', () => {
    render(<VideoFacade videos={mockVideos} locale="es" />);
    const playButtons = screen.getAllByRole('button', { name: /Video \d+/ });
    fireEvent.click(playButtons[0]);
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('no renderiza nada si array vacío', () => {
    render(<VideoFacade videos={[]} locale="es" />);
    expect(screen.queryByText('Videos')).not.toBeInTheDocument();
  });

  it('usa inglés cuando locale es en', () => {
    render(<VideoFacade videos={mockVideos} locale="en" />);
    expect(screen.getByText('Videos')).toBeInTheDocument();
  });

  it('usa el título de YouTube cuando lo hay y «Video N» cuando no', () => {
    render(
      <VideoFacade
        videos={mockVideos.slice(0, 2)}
        locale="es"
        titulos={['Recorrido por la casa', null]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Recorrido por la casa' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Video 2' })).toBeInTheDocument();
  });
});
