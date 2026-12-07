/**
 * Model used for reading documents. Chosen from Firebase's "Supported models" page (billing not required, stable):
 * https://firebase.google.com/docs/ai-logic/models — change it here if Google retires it.
 */
export const GEMINI_MODEL = 'gemini-3.8-flash';
/** Tried when the main model is overloaded (429 / 5xx), so a Google capacity blip does not stop an import. */
export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
