'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { SignOutIcon } from '@phosphor-icons/react/ssr';
import { cerrarSesion } from '@/lib/logout';
import styles from './LogoutButton.module.css';

export function LogoutButton() {
  const en = useParams().locale === 'en';
  const [saliendo, setSaliendo] = useState(false);
  const [fallo, setFallo] = useState(false);

  const salir = async () => {
    setSaliendo(true);
    setFallo(false);
    try {
      await cerrarSesion();
    } catch {
      setSaliendo(false);
      setFallo(true);
    }
  };

  return (
    <>
      <button type="button" onClick={salir} disabled={saliendo} className={styles.boton}>
        <SignOutIcon size={18} aria-hidden />
        {en ? 'Sign out' : 'Cerrar sesión'}
      </button>
      {fallo && (
        <p role="alert" className={styles.error}>
          {en ? 'Could not sign out. Try again.' : 'No se pudo cerrar la sesión. Intenta de nuevo.'}
        </p>
      )}
    </>
  );
}
