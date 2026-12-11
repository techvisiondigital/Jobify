/** Errors safe to show to users (validation messages written by Jobify). */
export function userError(message, status = 400) {
  return Object.assign(new Error(message), { status, expose: true });
}

/** Message for the browser: only Jobify's own validation text, never library/network details. */
export function clientMessage(err, fallback) {
  return err?.expose ? err.message : fallback;
}
