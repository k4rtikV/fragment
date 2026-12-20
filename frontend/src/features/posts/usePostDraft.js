import { useEffect, useRef, useState } from 'react';
import { inspectImageFile } from './postUtils.js';
import { emptyDraft, hasDraft, readDraft, writeDraft } from './draftStore.js';

export function usePostDraft({ userId, editing, initialText }) {
  const [draft, setDraft] = useState(() => emptyDraft(initialText));
  const [status, setStatus] = useState(editing || !userId ? 'idle' : 'loading');
  const [restoredImageSize, setRestoredImageSize] = useState(null);
  const current = useRef(draft);
  const storageReady = useRef(false);
  const revision = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    if (editing || !userId)
      return () => {
        mounted.current = false;
      };

    let active = true;
    let restoring = true;
    const published = new Set();
    function onPublished(event) {
      if (event.detail.userId !== userId) return;
      const { revision: publishedRevision, cleared } = event.detail;
      published.add(publishedRevision);
      if (restoring || current.current.revision !== publishedRevision) return;
      revision.current += 1;
      current.current = emptyDraft();
      setDraft(current.current);
      setRestoredImageSize(null);
      setStatus(cleared ? 'idle' : 'error');
    }
    window.addEventListener('fragment-draft-published', onPublished);
    // Local storage should not hold the feed indefinitely if the browser stalls.
    // Leave an unread record untouched and allow posting with a storage warning.
    function storageUnavailable() {
      if (!active) return;
      active = false;
      clearTimeout(restoreTimeout);
      storageReady.current = false;
      restoring = false;
      setStatus('unavailable');
    }
    const restoreTimeout = setTimeout(storageUnavailable, 4000);
    readDraft(userId)
      .then(async (saved) => {
        if (!active) return;
        // Reserve the image's normal aspect ratio before revealing an expanded
        // draft. A failed decode must not prevent restoration or removal.
        let imageSize = null;
        if (saved.file) {
          imageSize = { file: saved.file, ...(await inspectImageFile(saved.file)) };
        }
        if (!active) return;
        clearTimeout(restoreTimeout);
        const wasPublished = published.has(saved.revision);
        const restored = wasPublished ? emptyDraft() : saved;
        restoring = false;
        setRestoredImageSize(wasPublished ? null : imageSize);
        current.current = restored;
        setDraft(restored);
        storageReady.current = true;
        setStatus(hasDraft(restored) ? 'saved' : 'idle');
      })
      .catch(storageUnavailable);

    return () => {
      active = false;
      window.removeEventListener('fragment-draft-published', onPublished);
      clearTimeout(restoreTimeout);
      mounted.current = false;
    };
  }, [editing, userId]);

  const pendingContent = hasDraft(draft) && ['saving', 'error', 'unavailable'].includes(status);
  useEffect(() => {
    if (editing || !pendingContent) return;
    function warnBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [editing, pendingContent]);

  async function updateDraft(patch) {
    const next = { ...current.current, ...patch, revision: crypto.randomUUID() };
    if (next.file !== current.current.file) setRestoredImageSize(null);
    current.current = next;
    setDraft(next);
    if (editing) return true;
    if (!storageReady.current) return false;

    const operation = ++revision.current;
    setStatus('saving');
    try {
      // Queue immediately on each user action. IndexedDB orders write transactions
      // on the same store; only the latest completion may update the save indicator.
      await writeDraft(userId, next);
      if (mounted.current && revision.current === operation) {
        setStatus(hasDraft(next) ? 'saved' : 'idle');
      }
      return true;
    } catch {
      if (mounted.current && revision.current === operation) setStatus('error');
      return false;
    }
  }

  return { draft, updateDraft, status, restoredImageSize };
}
