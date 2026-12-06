export const GITHUB_TOKEN_STORAGE_KEY = 'github_personal_token';
export const GITHUB_USER_STORAGE_KEY = 'github_api_user';
export const GITHUB_OWNER_LOGIN = 'tomekdot';

/**
 * Strips whitespace, quotes, `.env` assignment prefixes (`GITHUB_TOKEN=`),
 * or HTTP header prefixes (`Authorization:`, `Bearer`, `token`) from a pasted PAT.
 */
export function normalizeGithubToken(raw: string | null | undefined): string {
  if (!raw) return '';
  let cleaned = String(raw).trim();
  if (!cleaned) return '';

  // Strip env assignment like GITHUB_TOKEN=...
  cleaned = cleaned.replace(/^GITHUB_TOKEN\s*=\s*/i, '').trim();

  // Strip surrounding matching quotes
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Strip Authorization / Bearer / token prefixes if someone pasted a full header
  cleaned = cleaned
    .replace(/^Authorization\s*:\s*/i, '')
    .replace(/^(Bearer|token)\s+/i, '')
    .trim();

  // Re-strip surrounding quotes if needed
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  // GitHub PATs contain no whitespace/newlines
  cleaned = cleaned.replace(/[\r\n\s]+/g, '');
  return cleaned;
}

export function getStoredGithubToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(GITHUB_TOKEN_STORAGE_KEY) || '';
    const normalized = normalizeGithubToken(raw);
    if (!normalized && raw) {
      window.localStorage.removeItem(GITHUB_TOKEN_STORAGE_KEY);
    } else if (normalized && normalized !== raw) {
      window.localStorage.setItem(GITHUB_TOKEN_STORAGE_KEY, normalized);
    }
    return normalized;
  } catch {
    return '';
  }
}

export function saveStoredGithubToken(raw: string): string {
  const normalized = normalizeGithubToken(raw);
  if (typeof window === 'undefined') return normalized;
  try {
    if (normalized) {
      window.localStorage.setItem(GITHUB_TOKEN_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(GITHUB_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function clearStoredGithubToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GITHUB_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(GITHUB_USER_STORAGE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function buildGithubHeaders(
  token?: string,
  accept = 'application/vnd.github+json'
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
  };
  const clean = normalizeGithubToken(token);
  if (clean) {
    headers.Authorization = `Bearer ${clean}`;
  }
  return headers;
}

export interface GithubVerifyResult {
  ok: boolean;
  status: number;
  login?: string;
  networkError?: boolean;
  viaBackend?: boolean;
}

export async function verifyGithubIdentity(
  token: string,
  hasBackend = false
): Promise<GithubVerifyResult> {
  const clean = normalizeGithubToken(token);
  if (!clean) {
    return { ok: false, status: 401 };
  }

  // Direct browser check
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: buildGithubHeaders(clean),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      return {
        ok: true,
        status: res.status,
        login: typeof data?.login === 'string' ? data.login : undefined,
      };
    }

    // Some fine-grained PATs work with `token` or lack /user scope (403) while 401 means rejected credentials
    if (res.status === 401 && hasBackend) {
      // Confirm once via backend only if needed? No — 401 from api.github.com directly is authoritative.
      return { ok: false, status: 401 };
    }
    return { ok: false, status: res.status };
  } catch {
    // Direct fetch blocked (e.g., VPN / firewall / browser extension) -> fall back to backend proxy
    if (hasBackend) {
      try {
        const proxyRes = await fetch('/api/github/verify', {
          method: 'POST',
          headers: {
            'x-github-token': clean,
          },
        });
        const data = await proxyRes.json().catch(() => null);
        if (proxyRes.ok && data?.ok) {
          return {
            ok: true,
            status: proxyRes.status,
            login: typeof data?.login === 'string' ? data.login : undefined,
            viaBackend: true,
          };
        }
        return {
          ok: false,
          status: proxyRes.status || 502,
          viaBackend: true,
        };
      } catch {
        return { ok: false, status: 0, networkError: true };
      }
    }
    return { ok: false, status: 0, networkError: true };
  }
}
