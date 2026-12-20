import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import styles from './Posts.module.css';

function ImageLightbox({ image, alt, onClose, triggerRef }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const backdropPressed = useRef(false);
  const [failed, setFailed] = useState(false);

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
      className={styles.lightbox}
      aria-label="Image preview"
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
      <button
        ref={closeRef}
        type="button"
        className={styles.lightboxClose}
        aria-label="Close image preview"
        onClick={onClose}
      >
        <X size={24} aria-hidden="true" />
      </button>
      {failed ? (
        <p className={styles.lightboxError} role="alert">
          Could not load this image.
        </p>
      ) : (
        <img
          className={styles.lightboxImage}
          src={image.url}
          alt={alt}
          width={image.width}
          height={image.height}
          onError={() => setFailed(true)}
        />
      )}
    </dialog>
  );
}

export function PostImage({ image, authorName, detail = false }) {
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const triggerRef = useRef(null);
  const alt = `Image shared by ${authorName}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.postImageWrap}
        aria-label={
          failed ? `Retry image shared by ${authorName}` : `Expand image shared by ${authorName}`
        }
        aria-haspopup={failed ? undefined : 'dialog'}
        title={failed ? 'Retry image' : 'View larger image'}
        onClick={() => (failed ? setFailed(false) : setExpanded(true))}
      >
        {failed ? (
          <span className={styles.imageUnavailable}>Image unavailable · Retry</span>
        ) : (
          <img
            className={styles.postImage}
            src={image.url}
            alt={alt}
            width={image.width}
            height={image.height}
            loading={detail ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => setFailed(true)}
          />
        )}
      </button>
      {expanded && (
        <ImageLightbox
          image={image}
          alt={alt}
          triggerRef={triggerRef}
          onClose={() => setExpanded(false)}
        />
      )}
    </>
  );
}
