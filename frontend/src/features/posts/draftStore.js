import { maxPostLength, validateImageFile } from './postUtils.js';

const databaseName = 'fragment-post-drafts';
const storeName = 'drafts';
let connection;

export function emptyDraft(initialText = '') {
  return { text: initialText, file: null, collapsed: false };
}

export function hasDraft(draft) {
  return Boolean(draft.text.length || draft.file);
}

// Store the File itself rather than a temporary object URL or a base64 copy.
// The database is local to this browser origin; the account ID selects its record.
function openDatabase() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Draft storage is blocked.'));
      };
      request.onsuccess = () => {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          connection = undefined;
        };
        resolve(database);
      };
    }).catch((error) => {
      connection = undefined;
      throw error;
    });
  }
  return connection;
}

async function transaction(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('Draft transaction was aborted.'));
    tx.onerror = () => reject(tx.error ?? request.error);
  });
}

export async function readDraft(userId) {
  const saved = await transaction('readonly', (store) => store.get(userId));
  if (saved === undefined) return emptyDraft();
  if (
    typeof saved.text !== 'string' ||
    saved.text.length > maxPostLength ||
    typeof saved.collapsed !== 'boolean' ||
    (saved.file !== null && (!(saved.file instanceof File) || validateImageFile(saved.file)))
  ) {
    throw new Error('The saved draft could not be restored.');
  }
  return { text: saved.text, file: saved.file, collapsed: saved.collapsed };
}

export function writeDraft(userId, draft) {
  // Only retain actual content. A completely cleared or published draft leaves
  // no image, text, or disclosure preference behind.
  return transaction('readwrite', (store) =>
    hasDraft(draft) ? store.put(draft, userId) : store.delete(userId),
  );
}
