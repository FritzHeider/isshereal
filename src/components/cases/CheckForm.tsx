'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { parseProfileInput } from '@/lib/handle-parser';

/**
 * The check form on the use-case pages: one search box that hands a handle
 * and detected platform to the analyzer at /analyze?handle=<value>&platform=<platform>.
 */
export function CheckForm({
  label,
  placeholder,
  hint,
}: {
  label: string;
  placeholder: string;
  hint: React.ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const inputId = `${id}-handle`;
  const hintId = `${id}-hint`;
  const statusId = `${id}-status`;
  const [handle, setHandle] = useState('');
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = parseProfileInput(handle, 'instagram');
    const clean = parsed.handle || handle.trim().replace(/^@/, '').trim();
    if (!clean) {
      setError(true);
      return;
    }
    setError(false);
    setSending(true);
    const params = new URLSearchParams({ handle: clean });
    if (parsed.detectedPlatform) params.set('platform', parsed.detectedPlatform);
    router.push(`/analyze?${params.toString()}`);
  }

  return (
    <form className="dh-search uc-checkform" onSubmit={onSubmit} noValidate>
      <label className="dh-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="dh-search__box">
        <input
          id={inputId}
          className="dh-search__input uc-checkform__input"
          type="text"
          name="handle"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          value={handle}
          onChange={(e) => {
            setHandle(e.target.value);
            if (error) setError(false);
          }}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${statusId} ${hintId}` : hintId}
        />
        <button type="submit" className="dh-btn dh-btn--primary" disabled={sending}>
          {sending ? 'Checking…' : 'Check profile'}
        </button>
      </div>
      <p id={statusId} className="dh-search__status" data-tone="error" role="alert" hidden={!error}>
        Nothing checked yet. Paste a handle or link to start.
      </p>
      <p id={hintId} className="dh-search__hint">
        {hint}
      </p>
    </form>
  );
}
