import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { authReturnTo, safeReturnTo } from './returnTo.js';
import styles from './GuestAction.module.css';

const descriptions = {
  like: 'Sign in or create an account to like posts.',
  bookmark: 'Sign in or create an account to save posts for later.',
  comment: 'Sign in or create an account to join the conversation.',
};

function GuestPrompt({ action, returnTo, triggerRef, onClose }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const backdropPressed = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    closeRef.current.focus();

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [triggerRef]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPressed.current && event.target === event.currentTarget) onClose();
        backdropPressed.current = false;
      }}
    >
      <div className={styles.panel}>
        <div className={styles.heading}>
          <h2 id={titleId}>Join the conversation.</h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.close}
            aria-label="Close sign-in prompt"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <p id={descriptionId}>{descriptions[action]}</p>
        <div className={styles.actions}>
          <Link className={styles.primary} to="/login" state={{ returnTo }}>
            Sign in
          </Link>
          <Link className={styles.secondary} to="/signup" state={{ returnTo }}>
            Create account
          </Link>
        </div>
        <button type="button" className={styles.dismiss} onClick={onClose}>
          Continue browsing
        </button>
      </div>
    </dialog>
  );
}

export function GuestAction({ action, returnTo, children, ...buttonProps }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const location = useLocation();

  return (
    <>
      <button
        {...buttonProps}
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <GuestPrompt
          action={action}
          returnTo={returnTo ? safeReturnTo(returnTo) : authReturnTo(location)}
          triggerRef={triggerRef}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
