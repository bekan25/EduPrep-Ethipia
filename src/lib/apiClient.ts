import { auth } from './firebase.ts';

/**
 * Calls a protected backend API route with the signed-in user's Firebase ID token.
 * Automatically retries once with a forced token refresh on HTTP 401.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }

  const perform = async (forceRefresh: boolean): Promise<Response> => {
    const token = await user.getIdToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };

  const response = await perform(false);
  if (response.status === 401) {
    return perform(true);
  }
  return response;
}
