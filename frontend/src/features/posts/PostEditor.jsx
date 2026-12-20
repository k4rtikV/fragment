import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ImagePlus, LoaderCircle, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { useWrite, writeKey } from '../../hooks/useWrite.js';
import { finishPublishedDraft } from './draftStore.js';
import { Avatar } from './Avatar.jsx';
import { usePostDraft } from './usePostDraft.js';
import { profileKeys } from '../profiles/profilesApi.js';
import { createPost, postError, postKeys, refreshPostQueries, updatePost } from './postsApi.js';
import { textIssue } from '../../../../shared/inputPolicy.js';
import { authKey } from '../auth/authApi.js';
import { maxPostLength, inspectImageFile } from './postUtils.js';
import styles from './Posts.module.css';

export function EditPostEditor({ user, post, onCancel }) {
  const draftState = usePostDraft({ userId: user.id, editing: true, initialText: post.text ?? '' });
  return <PostEditor user={user} post={post} onCancel={onCancel} draftState={draftState} />;
}

export function PostEditor({ user, post, onCancel, draftState }) {
  const editing = Boolean(post);
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const textareaRef = useRef(null);
  const countId = editing ? `edit-${post.id}-length` : 'post-text-length';
  const contentId = editing ? `edit-${post.id}-content` : 'create-post-content';
  const { draft, updateDraft, status: draftStatus, restoredImageSize } = draftState;
  const { text, file, collapsed } = draft;
  const [animateDisclosure, setAnimateDisclosure] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const discardRef = useRef(null);
  const discardCancelRef = useRef(null);
  const [version] = useState(post?.version ?? 0);
  const [imageAction, setImageAction] = useState('keep');
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [checkingImage, setCheckingImage] = useState(false);
  const [selectedImageSize, setSelectedImageSize] = useState(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const mutation = useWrite(writeKey(user.id, editing ? 'post-change' : 'create-post', post?.id), {
    mutationFn: (values) =>
      editing
        ? updatePost({ ...values, id: post.id, version, viewerId: user.id })
        : createPost({ ...values, viewerId: user.id }),
    onSuccess: async (saved, values) => {
      if (!editing) {
        try {
          await finishPublishedDraft(user.id, values.revision);
        } catch {
          toast.warning('Post published. Local draft storage could not be cleared.');
        }
        if (mounted.current) {
          setImageAction('keep');
          setConfirmDiscard(false);
        }
      }
      if (queryClient.getQueryData(authKey)?.id === user.id)
        queryClient.setQueryData(postKeys.detailFor(saved.id, user.id), saved);
      await Promise.all([
        refreshPostQueries(queryClient, saved.id),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(user.username) }),
      ]);
      toast.success(editing ? 'Post updated.' : 'Post published.');
      if (editing && mounted.current) onCancel?.();
    },
  });
  const saving = mutation.isPending;

  useEffect(() => {
    if (editing) textareaRef.current?.focus();
  }, [editing]);

  useLayoutEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const existingImage = imageAction === 'keep' ? post?.image : null;
  const hasImage = Boolean(file || existingImage);
  const imageUrl = file ? preview : existingImage?.url;
  const imageSize =
    file && selectedImageSize?.file === file
      ? selectedImageSize
      : file && restoredImageSize?.file === file
        ? restoredImageSize
        : null;
  const textValidation = textIssue(text, maxPostLength, { allowEmpty: true });
  const validationError = textValidation || imageSize?.error;
  const hasDraft = Boolean(text.length || hasImage);
  const canSubmit =
    Boolean(text.trim() || hasImage) && !saving && !collapsed && !checkingImage && !validationError;
  const draftIssue = draftStatus === 'unavailable' || draftStatus === 'error';

  useEffect(() => {
    if (confirmDiscard) discardCancelRef.current?.focus({ preventScroll: true });
  }, [confirmDiscard]);

  function cancelDiscard() {
    setConfirmDiscard(false);
    discardRef.current?.focus({ preventScroll: true });
  }

  async function discardDraft() {
    setConfirmDiscard(false);
    setError(null);
    setImageAction('keep');
    await updateDraft({ text: '', file: null });
    textareaRef.current?.focus({ preventScroll: true });
  }

  async function selectImage(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected || checkingImage) return;
    setConfirmDiscard(false);
    setCheckingImage(true);
    const result = await inspectImageFile(selected);
    if (!mounted.current) return;
    setCheckingImage(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSelectedImageSize({ file: selected, ...result });
    void updateDraft({ file: selected });
    setImageAction('replace');
    setError(null);
  }

  function removeAttachment() {
    void updateDraft({ file: null });
    setImageAction('remove');
    setError(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setError(null);
    try {
      await mutation.mutateAsync({
        text: text.trim(),
        image: file,
        imageAction,
        revision: draft.revision,
      });
    } catch (failure) {
      const message = postError(failure);
      if (mounted.current) setError(message);
      else toast.error(message);
      if (failure.response?.status === 401)
        void queryClient.invalidateQueries({ queryKey: authKey });
    } finally {
      mutation.reset();
    }
  }

  return (
    <form
      className={`${editing ? styles.inlineEditor : styles.composer}${animateDisclosure ? ` ${styles.animateDisclosure}` : ''}`}
      onSubmit={submit}
      aria-busy={saving || checkingImage}
    >
      <fieldset className={styles.editorFields} disabled={saving}>
        <div className={styles.composerHeading}>
          {!editing && <Avatar name={user.displayName} username={user.username} />}
          <div className={styles.composerTitle}>
            <label htmlFor={editing ? `edit-${post.id}` : 'post-text'}>
              {editing ? 'Edit post' : 'Create post'}
            </label>
            {!editing && hasDraft && !draftIssue && (
              <span className={styles.draftSummary}>
                {draftStatus === 'saving' ? 'Saving draft…' : 'Draft saved locally'}
                {collapsed && hasImage ? ' · Image attached' : ''}
              </span>
            )}
            {!editing && draftIssue && (
              <span className={`${styles.draftSummary} ${styles.error}`} role="alert">
                Draft storage unavailable. Reload may lose changes or restore an older draft.
              </span>
            )}
          </div>
          {!editing && (
            <button
              type="button"
              className={`${styles.iconButton} ${styles.composerToggle}`}
              aria-label={collapsed ? 'Expand create post' : 'Collapse create post'}
              aria-expanded={!collapsed}
              aria-controls={contentId}
              title={collapsed ? 'Expand create post' : 'Collapse create post'}
              onClick={() => {
                setConfirmDiscard(false);
                setAnimateDisclosure(true);
                void updateDraft({ collapsed: !collapsed });
              }}
            >
              <ChevronDown size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        <div
          id={contentId}
          className={`${styles.editorRegion} ${collapsed ? styles.editorCollapsed : ''}`}
          inert={collapsed}
          aria-hidden={collapsed || undefined}
        >
          <div className={styles.editorClip}>
            <div className={styles.editorContent}>
              <textarea
                ref={textareaRef}
                aria-describedby={countId}
                id={editing ? `edit-${post.id}` : 'post-text'}
                value={text}
                onChange={(event) => {
                  void updateDraft({ text: event.target.value });
                  setError(null);
                }}
                dir="auto"
                aria-invalid={Boolean(textValidation)}
                maxLength={maxPostLength}
                placeholder="What's on your mind?"
                rows={4}
              />
              {imageUrl && (
                <div className={styles.preview}>
                  <img
                    src={imageUrl}
                    alt="Selected attachment"
                    width={imageSize?.width}
                    height={imageSize?.height}
                  />
                  <button
                    type="button"
                    className={styles.removeImage}
                    disabled={checkingImage}
                    onClick={removeAttachment}
                    aria-label="Remove attachment"
                  >
                    <X size={19} aria-hidden="true" />
                  </button>
                </div>
              )}
              <input
                type="file"
                ref={inputRef}
                onChange={selectImage}
                accept="image/jpeg,image/png,image/webp"
                hidden
              />
              {(error || validationError) && (
                <p className={styles.error} role="alert">
                  {error || validationError}
                </p>
              )}
              <div className={styles.composerFooter}>
                <button
                  className={styles.secondaryButton}
                  type="button"
                  disabled={checkingImage}
                  onClick={() => inputRef.current?.click()}
                >
                  <ImagePlus size={20} aria-hidden="true" />
                  <span>
                    {checkingImage ? 'Checking image…' : hasImage ? 'Replace image' : 'Add image'}
                  </span>
                </button>
                {!editing && hasDraft && (
                  <button
                    ref={discardRef}
                    className={styles.discardDraftButton}
                    type="button"
                    disabled={checkingImage}
                    onClick={() => setConfirmDiscard(true)}
                  >
                    Discard draft
                  </button>
                )}
                <span id={countId} className={styles.characterCount}>
                  {text.length}/{maxPostLength}
                </span>
                {editing && (
                  <button className={styles.secondaryButton} type="button" onClick={onCancel}>
                    Cancel
                  </button>
                )}
                <button className={styles.primaryButton} type="submit" disabled={!canSubmit}>
                  {saving ? (
                    <LoaderCircle size={18} className={styles.spinner} aria-hidden="true" />
                  ) : (
                    <Send size={18} aria-hidden="true" />
                  )}
                  {saving ? 'Saving…' : editing ? 'Save' : 'Post'}
                </button>
              </div>
              {!editing && confirmDiscard && hasDraft && (
                <div
                  className={styles.deletePrompt}
                  role="group"
                  aria-label="Confirm draft discard"
                >
                  <p>Discard this draft and its attachment?</p>
                  <button
                    ref={discardCancelRef}
                    className={styles.secondaryButton}
                    type="button"
                    onClick={cancelDiscard}
                  >
                    Cancel
                  </button>
                  <button
                    className={styles.dangerButton}
                    type="button"
                    onClick={() => void discardDraft()}
                  >
                    Discard
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
