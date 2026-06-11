export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export type UserSession = {
  token: string;
  user: {
    id: number;
    fullName: string;
    email: string;
    role: string;
    branchId: number | null;
    branch: string | null;
  };
};

export async function apiFetch(path: string, options: RequestInit = {}) {
  const session = localStorage.getItem('steakz-session');
  const token = session ? JSON.parse(session).token : null;
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  if (response.status === 401) {
    localStorage.removeItem('steakz-session');
    window.location.reload();
    throw new Error(typeof data === 'string' ? data : data.message || 'Session expired. Please log in again.');
  }
  if (!response.ok) {
    throw new Error(typeof data === 'string' ? data : data.detail || data.message || 'Request failed');
  }
  return data;
}
