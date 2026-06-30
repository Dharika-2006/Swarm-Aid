export const DEMO_EMAIL = 'operator@swarmaid.io';
export const DEMO_PASSWORD = 'swarm2024';

const AUTH_KEY = 'swarmaid_auth';
const USER_KEY = 'swarmaid_user';

export function isAuthenticated(): boolean {
  try {
    return localStorage.getItem(AUTH_KEY) === 'true';
  } catch {
    return false;
  }
}

export function login(email: string, password: string): boolean {
  if (email.toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) {
    localStorage.setItem(AUTH_KEY, 'true');
    localStorage.setItem(USER_KEY, email);
    return true;
  }
  return false;
}

export function logout(): void {
  try {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export function getUser(): string | null {
  try {
    return localStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}
