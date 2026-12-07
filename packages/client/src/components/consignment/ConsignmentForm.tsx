'use client';

// US3.1 / US3.3: formulario «Consigne su propiedad». Es el único formulario del sitio.
// No persiste nada (AC3.1.7): el estado vive solo en memoria y no hay CAPTCHA.
// Toda la lógica de validación y envío está en src/lib/consignment (funciones puras con tests).

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useForm } from '@mantine/form';
import { useTranslations } from 'next-intl';
import { DEPARTAMENTOS, municipiosDe } from '@/lib/consignment/locations';
import { vigilarCorreo } from '@/lib/consignment/email-monitor';
import { submitConsignment } from '@/lib/consignment/submit';
import {
  TIPOS_INMUEBLE,
  validateConsignment,
  type ConsignmentFormValues,
  type FieldErrorKey,
  type FieldName,
  type Idioma,
  type TipoInmueble,
} from '@/lib/consignment/validate';
import { buildConsignmentWhatsappUrl } from '@/lib/consignment/whatsapp-message';
import styles from './ConsignmentForm.module.css';
import { CampoConsigna } from './CampoConsigna';

type ConsignmentFormProps = {
  readonly locale: Idioma;
  /** Número de WhatsApp ya normalizado (solo dígitos) o null si no está configurado (T3). */
  readonly whatsappNumber: string | null;
  /** Enlace a la Política de Tratamiento de Datos del idioma de la página (AC3.3.1). */
  readonly dataPolicyHref: string;
};

type Notice = 'invalid' | 'rateLimited' | 'generic' | 'emailFailed';

const INITIAL_VALUES: ConsignmentFormValues = {
  nombre: '',
  telefono: '',
  email: '',
  tipo: '',
  departamento: '',
  municipio: '',
  valor: '',
  areaConstruida: '',
  areaLote: '',
  mensaje: '',
  consent: false,
  sitio: '',
};

export function ConsignmentForm({ locale, whatsappNumber, dataPolicyHref }: ConsignmentFormProps) {
  const t = useTranslations('consign');
  const form = useForm<ConsignmentFormValues>({
    mode: 'controlled',
    initialValues: INITIAL_VALUES,
  });
  const [succeeded, setSucceeded] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  // Nota de monitoreo de US3.2: requestId del envío y, si el correo a Juan se retrasa o falla, el
  // enlace de WhatsApp con los mismos datos (solo en memoria, AC3.1.7).
  const [seguimiento, setSeguimiento] = useState<string | null>(null);
  const [retraso, setRetraso] = useState(false);
  const [whatsappRetraso, setWhatsappRetraso] = useState<string | null>(null);

  useEffect(() => {
    if (seguimiento === null) return;
    const control = new AbortController();
    void vigilarCorreo(seguimiento, { signal: control.signal }).then((resultado) => {
      if (resultado === 'retraso') setRetraso(true);
    });
    return () => control.abort();
  }, [seguimiento]);

  const errorText = (key: FieldErrorKey): string => {
    switch (key) {
      case 'required':
        return t('errors.required');
      case 'invalidEmail':
        return t('errors.invalidEmail');
      case 'invalidPhone':
        return t('errors.invalidPhone');
      case 'invalidNumber':
        return t('errors.invalidNumber');
      case 'invalidOption':
        return t('errors.invalidOption');
      case 'consentRequired':
        return t('errors.consentRequired');
    }
  };

  const tipoLabel = (tipo: TipoInmueble): string => {
    switch (tipo) {
      case 'CASA':
        return t('types.CASA');
      case 'APARTAMENTO':
        return t('types.APARTAMENTO');
      case 'LOTE_CAMPESTRE':
        return t('types.LOTE_CAMPESTRE');
      case 'LOTE_URBANO':
        return t('types.LOTE_URBANO');
      case 'FINCA':
        return t('types.FINCA');
      case 'LOCAL_COMERCIAL':
        return t('types.LOCAL_COMERCIAL');
      case 'BODEGA':
        return t('types.BODEGA');
      case 'OFICINA':
        return t('types.OFICINA');
    }
  };

  const noticeText = (value: Exclude<Notice, 'emailFailed'>): string => {
    switch (value) {
      case 'invalid':
        return t('formErrors.invalid');
      case 'rateLimited':
        return t('formErrors.rateLimited');
      case 'generic':
        return t('formErrors.generic');
    }
  };

  const translateErrors = (errors: Partial<Record<FieldName, FieldErrorKey>>) => {
    const messages: Partial<Record<FieldName, string>> = {};
    for (const field of Object.keys(errors) as FieldName[]) {
      const key = errors[field];
      if (key !== undefined) messages[field] = errorText(key);
    }
    return messages;
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return; // AC3.1.6: una solicitud a la vez.

    setNotice(null);
    setFallbackUrl(null);

    // AC3.1.2: errores junto a cada campo con form.setErrors(), sin notificación flotante.
    const validation = validateConsignment(form.getValues(), locale);
    if (!validation.ok) {
      form.setErrors(translateErrors(validation.errors));
      return;
    }
    form.clearErrors();

    inFlight.current = true;
    setPending(true);
    try {
      const outcome = await submitConsignment(validation.payload);
      switch (outcome.status) {
        case 'success':
          setSucceeded(true);
          if (outcome.requestId !== undefined) {
            setSeguimiento(outcome.requestId);
            if (whatsappNumber !== null) {
              setWhatsappRetraso(
                buildConsignmentWhatsappUrl({
                  number: whatsappNumber,
                  payload: validation.payload,
                }),
              );
            }
          }
          break;
        case 'email_failed':
          // AC3.1.5: se conservan los datos y se ofrece el respaldo; abrir WhatsApp es acción del usuario.
          setNotice('emailFailed');
          if (whatsappNumber !== null) {
            setFallbackUrl(
              buildConsignmentWhatsappUrl({ number: whatsappNumber, payload: validation.payload }),
            );
          }
          break;
        case 'consent_required':
          form.setErrors({ consent: errorText('consentRequired') });
          break;
        case 'invalid':
          setNotice('invalid');
          break;
        case 'rate_limited':
          setNotice('rateLimited');
          break;
        case 'error':
          setNotice('generic');
          break;
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (succeeded) {
    // AC3.1.4: confirmación en el idioma de la página, sin botón de WhatsApp. Solo si el correo a
    // Juan se retrasa o falla aparece el aviso con la opción de WhatsApp (nota de monitoreo, US3.2).
    return (
      <>
        <div className={styles.success} role="status">
          <h2 className={styles.successTitle}>{t('success.title')}</h2>
          <p className={styles.successBody}>{t('success.body')}</p>
        </div>
        {retraso && (
          <div className={styles.notice} role="alert">
            <p className={styles.noticeTitle}>{t('delay.title')}</p>
            <p className={styles.noticeBody}>{t('delay.body')}</p>
            {whatsappRetraso !== null && (
              <>
                <p className={styles.noticeBody}>{t('delay.whatsappBody')}</p>
                <a
                  className={styles.whatsapp}
                  href={whatsappRetraso}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('delay.button')}
                </a>
              </>
            )}
          </div>
        )}
      </>
    );
  }

  const municipios = municipiosDe(form.values.departamento);
  const placeholderSelect = t('placeholders.select');

  /** Valor y eventos de un campo de @mantine/form (lógica sin interfaz) para un control nativo. */
  const enlazar = (nombre: keyof ConsignmentFormValues) => {
    const { value, onChange, onBlur, onFocus } = form.getInputProps(nombre);
    return { value: value as string, onChange, onBlur, onFocus };
  };
  const errorDe = (nombre: keyof ConsignmentFormValues) => form.errors[nombre];
  const errorConsentimiento = form.errors.consent;

  return (
    <form className={styles.form} noValidate onSubmit={(event) => void handleSubmit(event)}>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t('sections.personal')}</h2>
        <div className={styles.grid}>
          <CampoConsigna
            id="consigna-nombre"
            className={styles.fullRow}
            etiqueta={t('fields.nombre')}
            requerido
            error={errorDe('nombre')}
          >
            {(a11y) => <input {...a11y} type="text" autoComplete="name" {...enlazar('nombre')} />}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-telefono"
            etiqueta={t('fields.telefono')}
            requerido
            error={errorDe('telefono')}
          >
            {(a11y) => <input {...a11y} type="tel" autoComplete="tel" {...enlazar('telefono')} />}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-email"
            etiqueta={t('fields.email')}
            requerido
            error={errorDe('email')}
          >
            {(a11y) => <input {...a11y} type="email" autoComplete="email" {...enlazar('email')} />}
          </CampoConsigna>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t('sections.property')}</h2>
        <div className={styles.grid}>
          <CampoConsigna
            id="consigna-tipo"
            className={styles.fullRow}
            etiqueta={t('fields.tipo')}
            requerido
            error={errorDe('tipo')}
          >
            {(a11y) => (
              <select {...a11y} {...enlazar('tipo')}>
                <option value="">{placeholderSelect}</option>
                {TIPOS_INMUEBLE.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {tipoLabel(tipo)}
                  </option>
                ))}
              </select>
            )}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-departamento"
            etiqueta={t('fields.departamento')}
            requerido
            error={errorDe('departamento')}
          >
            {(a11y) => (
              <select
                {...a11y}
                {...enlazar('departamento')}
                onChange={(event) => {
                  form.setFieldValue('departamento', event.currentTarget.value);
                  form.setFieldValue('municipio', '');
                }}
              >
                <option value="">{placeholderSelect}</option>
                {DEPARTAMENTOS.map((departamento) => (
                  <option key={departamento} value={departamento}>
                    {departamento}
                  </option>
                ))}
              </select>
            )}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-municipio"
            etiqueta={t('fields.municipio')}
            requerido
            error={errorDe('municipio')}
          >
            {(a11y) => (
              <select {...a11y} disabled={municipios.length === 0} {...enlazar('municipio')}>
                <option value="">
                  {municipios.length === 0 ? t('placeholders.municipioFirst') : placeholderSelect}
                </option>
                {municipios.map((municipio) => (
                  <option key={municipio} value={municipio}>
                    {municipio}
                  </option>
                ))}
              </select>
            )}
          </CampoConsigna>
          <CampoConsigna id="consigna-valor" etiqueta={t('fields.valor')} error={errorDe('valor')}>
            {(a11y) => <input {...a11y} type="text" inputMode="numeric" {...enlazar('valor')} />}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-area-construida"
            etiqueta={t('fields.areaConstruida')}
            error={errorDe('areaConstruida')}
          >
            {(a11y) => (
              <input {...a11y} type="text" inputMode="decimal" {...enlazar('areaConstruida')} />
            )}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-area-lote"
            etiqueta={t('fields.areaLote')}
            error={errorDe('areaLote')}
          >
            {(a11y) => <input {...a11y} type="text" inputMode="decimal" {...enlazar('areaLote')} />}
          </CampoConsigna>
          <CampoConsigna
            id="consigna-mensaje"
            className={styles.fullRow}
            etiqueta={t('fields.mensaje')}
            error={errorDe('mensaje')}
          >
            {(a11y) => <textarea {...a11y} rows={4} {...enlazar('mensaje')} />}
          </CampoConsigna>
        </div>
      </section>

      <div className={styles.consent}>
        <input
          id="consigna-consentimiento"
          type="checkbox"
          className={styles.consentBox}
          required
          aria-invalid={errorConsentimiento ? true : undefined}
          aria-describedby={[
            'consigna-consentimiento-politica',
            errorConsentimiento ? 'consigna-consentimiento-error' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          {...form.getInputProps('consent', { type: 'checkbox' })}
        />
        <div className={styles.consentTexto}>
          <label htmlFor="consigna-consentimiento" className={styles.consentLabel}>
            {t('consent.label')}
            <span className={styles.asterisco} aria-hidden="true">
              {' *'}
            </span>
          </label>
          <p id="consigna-consentimiento-politica" className={styles.consentDescription}>
            <a href={dataPolicyHref} target="_blank" rel="noopener noreferrer">
              {t('consent.policy')}
            </a>
          </p>
          {errorConsentimiento && (
            <p id="consigna-consentimiento-error" className={styles.error}>
              {errorConsentimiento}
            </p>
          )}
        </div>
      </div>

      {/* AC3.4.1: honeypot. Invisible para personas, sin etiqueta ni foco; los bots lo rellenan. */}
      <input
        type="text"
        name="sitio"
        className={styles.honeypot}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.values.sitio}
        onChange={(event) => form.setFieldValue('sitio', event.currentTarget.value)}
      />

      {notice !== null && (
        <div className={styles.notice} role="alert">
          {notice === 'emailFailed' ? (
            <>
              <p className={styles.noticeTitle}>{t('fallback.title')}</p>
              <p className={styles.noticeBody}>{t('fallback.body')}</p>
              {fallbackUrl !== null && (
                <a
                  className={styles.whatsapp}
                  href={fallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('fallback.button')}
                </a>
              )}
            </>
          ) : (
            <p className={styles.noticeBody}>{noticeText(notice)}</p>
          )}
        </div>
      )}

      <button type="submit" className={styles.submit} disabled={pending} aria-busy={pending}>
        {pending ? t('submitting') : t('submit')}
      </button>
    </form>
  );
}
