import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, LoaderCircle, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from './Avatar.jsx';
import { profileKeys } from '../profiles/profilesApi.js';
import { createPost, postError, postKeys, refreshPostQueries, updatePost } from './postsApi.js';
import { maxPostLength, validateImageFile } from './postUtils.js';
import styles from './Posts.module.css';

export function PostEditor({ user, post, onCancel }) {
  const editing = Boolean(post);
  const queryClient = useQueryClient();
  const inputRef = useRef(null);
  const [text, setText] = useState(post?.text ?? '');
  const [version] = useState(post?.version ?? 0);
  const [imageAction, setImageAction] = useState('keep');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const mutation = useMutation({
    mutationFn: (values) =>
      editing ? updatePost({ ...values, id: post.id, version }) : createPost(values),
  });

  useEffect(() => {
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
  const canSubmit = Boolean(text.trim() || hasImage) && !saving;

  function selectImage(event) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    const issue = validateImageFile(selected);
    if (issue) {
      setError(issue);
      return;
    }
    setFile(selected);
    setImageAction('replace');
    setError(null);
  }

  function removeAttachment() {
    setFile(null);
    setImageAction('remove');
    setError(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(null);

    try {
      const saved = await mutation.mutateAsync({ text: text.trim(), image: file, imageAction });
      queryClient.setQueryData(postKeys.detailFor(saved.id, user.id), saved);
      await Promise.all([
        refreshPostQueries(queryClient, saved.id),
        queryClient.invalidateQueries({ queryKey: profileKeys.detail(user.username) }),
      ]);
      toast.success(editing ? 'Post updated.' : 'Post published.');
      if (editing) {
        onCancel?.();
      } else {
        setText('');
        setFile(null);
        setImageAction('keep');
      }
    } catch (failure) {
      setError(postError(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className={editing ? styles.inlineEditor : styles.composer}
      onSubmit={submit}
      aria-busy={saving}
    >
      <fieldset className={styles.editorFields} disabled={saving}>
        <div className={styles.composerHeading}>
          {!editing && <Avatar name={user.displayName} username={user.username} />}
          <label htmlFor={editing ? `edit-${post.id}` : 'post-text'}>
            {editing ? 'Edit post' : 'Create post'}
          </label>
        </div>
        <textarea
          id={editing ? `edit-${post.id}` : 'post-text'}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          maxLength={maxPostLength}
          placeholder="What's on your mind?"
          rows={4}
        />
        {imageUrl && (
          <div className={styles.preview}>
            <img src={imageUrl} alt="Selected attachment" />
            <button
              type="button"
              className={styles.removeImage}
              onClick={removeAttachment}
              aria-label="Remove attachment"
            >
              <X size={19} />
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
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.composerFooter}>
          <button
            className={styles.secondaryButton}
            type="button"
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus size={20} />
            <span>{hasImage ? 'Replace image' : 'Add image'}</span>
          </button>
          <span className={styles.characterCount}>
            {text.length}/{maxPostLength}
          </span>
          {editing && (
            <button className={styles.secondaryButton} type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button className={styles.primaryButton} type="submit" disabled={!canSubmit}>
            {saving ? <LoaderCircle size={18} className={styles.spinner} /> : <Send size={18} />}
            {saving ? 'Saving…' : editing ? 'Save' : 'Post'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
