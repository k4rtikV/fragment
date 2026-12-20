import { useState } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import styles from './AuthForm.module.css';

export function Field({ id, label, error, children, hint }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <p className={styles.fieldError} id={`${id}-description`}>
          {error}
        </p>
      ) : hint ? (
        <p className={styles.hint} id={`${id}-description`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function PasswordField({ register, error, autocomplete, hint, onChange }) {
  const [visible, setVisible] = useState(false);

  return (
    <Field id="password" label="Password" error={error} hint={hint}>
      <div className={styles.passwordWrap}>
        <input
          id="password"
          type={visible ? 'text' : 'password'}
          autoComplete={autocomplete}
          className={styles.passwordInput}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? 'password-description' : undefined}
          {...register('password', { onChange })}
        />
        <button
          type="button"
          className={styles.passwordToggle}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </div>
    </Field>
  );
}

export function AuthCard({ title, description, formError, children, footer, returnTo = '/' }) {
  return (
    <section className={`${styles.card} route-enter`} aria-labelledby="auth-title">
      <h1 id="auth-title">{title}</h1>
      <p className={styles.description}>{description}</p>
      {formError && (
        <p className={styles.formError} role="alert">
          {formError}
        </p>
      )}
      {children}
      <p className={styles.footer}>{footer}</p>
      <Link className={styles.guestLink} to={returnTo}>
        Continue as a guest
      </Link>
    </section>
  );
}

export function SubmitButton({ submitting, children }) {
  return (
    <button type="submit" className={styles.submitButton} disabled={submitting}>
      {submitting && <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" />}
      {submitting ? 'Please wait…' : children}
    </button>
  );
}

export { styles };
