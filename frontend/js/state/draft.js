// The customer's draft design, stored by the backend in Supabase. This browser keeps only the
// draft's anonymous token in localStorage (no account, no cross-device resume); the backend keeps
// the design for 30 days after the last save. The backend computes every new revision; this module
// caches the latest one and serialises requests so edits cannot overtake each other.
import { applyServerDraftOperations, createServerDraft, getServerDraft, restoreServerDraft } from '../api/client.js';

const TOKEN_KEY = 'wardrobe_draft_token';
const DEFAULT_REQUEST = { type: 'hinged', dimensions: { width: 2400, height: 2400, depth: 600 }, template: 'mixed' };

let current = null;
let memoryToken = null; // fallback when localStorage is unavailable
let queue = Promise.resolve();

function token() {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? memoryToken;
  } catch (e) {
    return memoryToken;
  }
}

function setToken(value) {
  memoryToken = value;
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    // Storage unavailable: the draft lives only as long as this page.
  }
}

// The latest revision this page has seen, or null before fetchDraft()/createDraft() resolve.
export const loadDraft = () => current;

// The stored draft for this browser, or null when there is none or it has expired.
export async function fetchDraft() {
  if (current) return current;
  const t = token();
  if (!t) return null;
  try {
    current = await getServerDraft(t);
  } catch (error) {
    if (error.status !== 404) throw error;
    setToken(null); // expired or unknown: start afresh
  }
  return current;
}

export function clearDraft() {
  current = null;
  setToken(null);
}

export async function createDraft({ type, dimensions, template }) {
  const { token: t, design } = await createServerDraft(type, dimensions, template);
  setToken(t);
  current = design;
  return design;
}

// The stored draft, or a default one when a page is opened directly.
export async function ensureDraft() {
  return (await fetchDraft()) ?? createDraft(DEFAULT_REQUEST);
}

function enqueue(step) {
  const result = queue.then(async () => {
    await ensureDraft();
    current = await step(token());
    return current;
  });
  queue = result.catch(() => {});
  return result;
}

// Applies a batch to the current draft. Batches run one after another, each on the result of the previous.
export const applyDraftOperations = (operations) => enqueue((t) => applyServerDraftOperations(t, operations));

// Puts back an earlier revision of this draft (undo of an applied proposal), saved as a new revision.
export const restoreDraft = (design) => enqueue((t) => restoreServerDraft(t, design));
