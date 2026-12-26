'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PageHead } from '@/components/direct/Kit';

type CategoryId = 'general' | 'api' | 'takedown' | 'support';
type Field = 'name' | 'email' | 'message';
type Phase = 'open' | 'preparing' | 'ready';

const CATEGORIES: { id: CategoryId; label: string; to: string; hint: string }[] = [
  { id: 'general', label: 'General question', to: 'support@isshereal.com', hint: 'Anything about a report or how the site works.' },
  { id: 'api', label: 'API and limits', to: 'enterprise@isshereal.com', hint: 'Higher limits or building on the API.' },
  { id: 'takedown', label: 'Remove a cached report', to: 'privacy@isshereal.com', hint: 'For profile owners. Include the handle below.' },
  { id: 'support', label: 'Bug or technical fault', to: 'support@isshereal.com', hint: 'What you did, what you expected, what happened.' },
];

const CHANNELS: { title: string; address: string; note: string }[] = [
  { title: 'General support', address: 'support@isshereal.com', note: 'Reports, results, bugs.' },
  { title: 'API and partnerships', address: 'enterprise@isshereal.com', note: 'Limits and integrations.' },
  { title: 'Security disclosures', address: 'security@isshereal.com', note: 'Vulnerabilities, privately.' },
  { title: 'Privacy and legal', address: 'privacy@isshereal.com', note: 'GDPR and CCPA requests.' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_MESSAGE = 20;

function validate(values: Record<Field, string>): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (!values.name.trim()) errors.name = 'Write a name, so we know what to call you.';
  if (!values.email.trim()) errors.email = 'We need an address to reply to.';
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = 'That address is missing something. Check the part after the @.';
  const len = values.message.trim().length;
  if (len === 0) errors.message = 'The message is empty. Tell us what you need.';
  else if (len < MIN_MESSAGE) errors.message = `A little more detail, please: at least ${MIN_MESSAGE} characters (${len} so far).`;
  return errors;
}

function makeReference(): string {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const tail = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  return `ISR-${ymd}-${tail}`;
}

export default function ContactPage() {
  const [category, setCategory] = useState<CategoryId>('general');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [attempted, setAttempted] = useState(false);
  const [phase, setPhase] = useState<Phase>('open');
  const [reference, setReference] = useState('');
  const [preparedAt, setPreparedAt] = useState<Date | null>(null);

  const refs = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    message: useRef<HTMLTextAreaElement>(null),
  };
  const receiptRef = useRef<HTMLHeadingElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const values = { name, email, message };
  const chosen = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (phase === 'ready') receiptRef.current?.focus();
  }, [phase]);

  /** After the first attempt, re-check a field as soon as it changes. */
  const recheck = (field: Field, value: string) => {
    if (!attempted) return;
    const next = validate({ ...values, [field]: value });
    setErrors((prev) => ({ ...prev, [field]: next[field] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    const found = validate(values);
    setErrors(found);
    const first = (['name', 'email', 'message'] as Field[]).find((f) => found[f]);
    if (first) {
      refs[first].current?.focus();
      return;
    }
    // The form has no server endpoint yet: the message is prepared in the
    // browser, and the next step hands it to the visitor's mail app.
    setPhase('preparing');
    timer.current = setTimeout(() => {
      setReference(makeReference());
      setPreparedAt(new Date());
      setPhase('ready');
    }, 600);
  };

  const reset = () => {
    setPhase('open');
    setMessage('');
    setErrors({});
    setAttempted(false);
    setReference('');
    requestAnimationFrame(() => refs.message.current?.focus());
  };

  const mailto = (() => {
    const subject = `[${reference}] ${chosen.label}`;
    const lines = [
      `Reference: ${reference}`,
      `Category: ${chosen.label}`,
      `Name: ${name.trim()}`,
      `Reply to: ${email.trim()}`,
      handle.trim() ? `Profile: ${handle.trim()}` : null,
      '',
      message.trim(),
    ].filter((l) => l !== null);
    return `mailto:${chosen.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  })();

  const errorCount = Object.values(errors).filter(Boolean).length;
  const busy = phase === 'preparing';

  return (
    <>
      <PageHead
        id="contact-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Contact' }]}
        title="Contact us"
        lede={
          <>
            Questions about a report, a cached report you want removed, API limits or a bug you found. Fill in the
            form and we will read every word. If the answer is in a report,{' '}
            <Link href="/analyze" className="dh-link">
              checking the profile
            </Link>{' '}
            is faster.
          </>
        }
      />

      <section className="dh-section" aria-labelledby="contact-form-title">
        <div className="dh-wrap">
          <div className="dh-two docs-contact">
            <div className="dh-panel">
              <div className="dh-panel__head">
                <h2 id="contact-form-title" className="dh-panel__title">
                  Send a message
                </h2>
              </div>

              {phase !== 'ready' ? (
                <div className="dh-panel__body">
                  <form
                    className="dh-form"
                    onSubmit={handleSubmit}
                    noValidate
                    aria-describedby={attempted && errorCount ? 'contact-errors' : undefined}
                  >
                    {attempted && errorCount > 0 ? (
                      <p id="contact-errors" className="dh-callout" data-tone="high" role="alert">
                        <strong>
                          {errorCount === 1 ? 'One field needs attention.' : `${errorCount} fields need attention.`}
                        </strong>
                      </p>
                    ) : null}

                    <fieldset className="dh-fieldset" disabled={busy}>
                      <legend>Topic</legend>
                      <div className="dh-chips">
                        {CATEGORIES.map((c) => (
                          <label key={c.id} className="dh-chip docs-choice">
                            <input
                              type="radio"
                              name="category"
                              value={c.id}
                              checked={category === c.id}
                              onChange={() => setCategory(c.id)}
                            />
                            {c.label}
                          </label>
                        ))}
                      </div>
                      <p className="dh-help">
                        {chosen.hint} Goes to <strong>{chosen.to}</strong>.
                      </p>
                    </fieldset>

                    <div className="dh-fields">
                      <div className="dh-field">
                        <label className="dh-field__label" htmlFor="c-name">
                          Your name <span className="dh-field__optional">(required)</span>
                        </label>
                        <input
                          ref={refs.name}
                          id="c-name"
                          name="name"
                          type="text"
                          className="dh-input"
                          autoComplete="name"
                          placeholder="Alex Morgan"
                          value={name}
                          disabled={busy}
                          aria-invalid={errors.name ? true : undefined}
                          aria-describedby={errors.name ? 'c-name-error' : undefined}
                          onChange={(e) => {
                            setName(e.target.value);
                            recheck('name', e.target.value);
                          }}
                        />
                        {errors.name ? (
                          <p className="dh-error" id="c-name-error">
                            {errors.name}
                          </p>
                        ) : null}
                      </div>

                      <div className="dh-field">
                        <label className="dh-field__label" htmlFor="c-email">
                          Your email <span className="dh-field__optional">(required)</span>
                        </label>
                        <input
                          ref={refs.email}
                          id="c-email"
                          name="email"
                          type="email"
                          inputMode="email"
                          className="dh-input"
                          autoComplete="email"
                          placeholder="alex@studio.com"
                          value={email}
                          disabled={busy}
                          aria-invalid={errors.email ? true : undefined}
                          aria-describedby={errors.email ? 'c-email-error' : undefined}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            recheck('email', e.target.value);
                          }}
                        />
                        {errors.email ? (
                          <p className="dh-error" id="c-email-error">
                            {errors.email}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="c-handle">
                        Profile in question <span className="dh-field__optional">(optional)</span>
                      </label>
                      <input
                        id="c-handle"
                        name="handle"
                        type="text"
                        className="dh-input"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="@username or a profile link"
                        value={handle}
                        disabled={busy}
                        aria-describedby="c-handle-hint"
                        onChange={(e) => setHandle(e.target.value)}
                      />
                      <p className="dh-help" id="c-handle-hint">
                        Needed for removal requests, useful for everything else.
                      </p>
                    </div>

                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="c-message">
                        Message <span className="dh-field__optional">(required)</span>
                      </label>
                      <textarea
                        ref={refs.message}
                        id="c-message"
                        name="message"
                        className="dh-textarea"
                        rows={6}
                        placeholder="What happened, and what you’d like us to do."
                        value={message}
                        disabled={busy}
                        aria-invalid={errors.message ? true : undefined}
                        aria-describedby={errors.message ? 'c-message-error' : 'c-message-hint'}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          recheck('message', e.target.value);
                        }}
                      />
                      {errors.message ? (
                        <p className="dh-error" id="c-message-error">
                          {errors.message}
                        </p>
                      ) : (
                        <p className="dh-help" id="c-message-hint">
                          At least {MIN_MESSAGE} characters. Links are fine.
                        </p>
                      )}
                    </div>

                    <div className="dh-stack">
                      <div>
                        <button
                          type="submit"
                          className="dh-btn dh-btn--primary dh-btn--lg"
                          disabled={busy}
                          aria-disabled={busy || undefined}
                        >
                          {busy ? 'Preparing…' : 'Send message'}
                        </button>
                      </div>
                      <p className="dh-help">
                        This form does not send anything by itself. On the next step you send the message from your
                        own mail app.
                      </p>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="dh-panel__body">
                  <div className="dh-callout docs-summary" data-tone="low">
                    <h3 id="receipt-title" className="docs-summary__title" ref={receiptRef} tabIndex={-1}>
                      Your message is ready, but not sent yet
                    </h3>
                    <p>
                      This page does not send email, so nothing has left your browser. Send it from your mail app
                      and the reference goes with it. We will quote it when we reply.
                    </p>
                  </div>

                  <dl className="dh-kv docs-kv">
                    <div>
                      <dt>Reference</dt>
                      <dd className="dh-num">{reference}</dd>
                    </div>
                    <div>
                      <dt>Topic</dt>
                      <dd>{chosen.label}</dd>
                    </div>
                    <div>
                      <dt>To</dt>
                      <dd>{chosen.to}</dd>
                    </div>
                    <div>
                      <dt>From</dt>
                      <dd>
                        {name.trim()} · {email.trim()}
                      </dd>
                    </div>
                    <div>
                      <dt>Prepared</dt>
                      <dd>
                        {preparedAt ? (
                          <time dateTime={preparedAt.toISOString()}>
                            {preparedAt.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </time>
                        ) : null}
                      </dd>
                    </div>
                    {handle.trim() ? (
                      <div>
                        <dt>Profile</dt>
                        <dd>{handle.trim()}</dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className="dh-row">
                    <a href={mailto} className="dh-btn dh-btn--primary dh-btn--lg">
                      Send it from your mail app
                    </a>
                    <button type="button" className="dh-btn dh-btn--ghost dh-btn--lg" onClick={reset}>
                      Write another
                    </button>
                  </div>
                </div>
              )}
            </div>

            <aside className="docs-side" aria-label="Other ways to reach us">
              <div className="dh-card">
                <h2 className="docs-title">Email us directly</h2>
                <ul role="list" className="docs-channels">
                  {CHANNELS.map((c) => (
                    <li key={c.address}>
                      <strong>{c.title}</strong>
                      <a href={`mailto:${c.address}`} className="dh-link">
                        {c.address}
                      </a>
                      <span>{c.note}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="dh-card">
                <h2 className="docs-title">Response time</h2>
                <p>
                  Removal requests for cached reports are handled within 48 business hours, as set out in the{' '}
                  <Link href="/privacy#pr-05" className="dh-link">
                    privacy policy
                  </Link>
                  .
                </p>
              </div>

              <div className="dh-card">
                <h2 className="docs-title">What to include</h2>
                <ul className="docs-plain">
                  <li>The handle or a link to the profile, if your message is about one.</li>
                  <li>For a bug: what you did, what you expected, and what happened.</li>
                  <li>For a removal request: the handle of the profile you own.</li>
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
