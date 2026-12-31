import { getFirebaseAuth } from '../lib/firebase';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:8000';

export async function deleteMyAccount(confirm: string): Promise<{ deleted: boolean }> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    throw new Error('You must be signed in to delete your account.');
  }
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(`${API_URL}/me`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirm }),
    });
  } catch {
    throw new Error('Cannot reach the Mintrail server. Please try again.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(body?.detail || `Could not delete account (${response.status}).`);
  }
  return response.json() as Promise<{ deleted: boolean }>;
}
