import { requestId, ServiceError, wait } from './common';

/**
 * Mock authentication: accepts any non-empty username/password pair except the password "sai".
 * No tokens and no route guard — real authentication is separate work. The password is never stored.
 */
export interface Session {
  username: string;
}

const KEY = 'staxi:session';

export async function signIn(username: string, password: string): Promise<Session> {
  await wait(400);
  const name = username.trim();
  if (!name || !password) throw new ServiceError('Nhập tên đăng nhập và mật khẩu', 422, requestId());
  if (password === 'sai') throw new ServiceError('Sai tên đăng nhập hoặc mật khẩu', 401, requestId());
  const session: Session = { username: name };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable (private mode): the mock session simply is not remembered.
  }
  return session;
}

export async function signOut(): Promise<void> {
  await wait(200);
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** The signed-in user of this tab, if any. */
export function currentSession(): Session | undefined {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : undefined;
  } catch {
    return undefined;
  }
}
