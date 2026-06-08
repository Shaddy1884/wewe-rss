export type WereadLoginTokens = {
  webLoginVid: string | number;
  accessToken: string;
};

export function mergeCookies(
  existingCookie: string,
  setCookieHeaders: string[] = [],
): string {
  const cookieMap = new Map<string, string>();

  for (const part of existingCookie.split(';')) {
    const trimmed = part.trim();
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      cookieMap.set(trimmed.slice(0, idx), trimmed.slice(idx + 1));
    }
  }

  for (const header of setCookieHeaders) {
    const firstPart = header.split(';')[0]?.trim() || '';
    const idx = firstPart.indexOf('=');
    if (idx > 0) {
      cookieMap.set(firstPart.slice(0, idx), firstPart.slice(idx + 1));
    }
  }

  return Array.from(cookieMap.entries())
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

export function buildWereadCookie(tokens: WereadLoginTokens): string {
  return mergeCookies('', [
    `wr_vid=${tokens.webLoginVid}`,
    `wr_skey=${tokens.accessToken}`,
  ]);
}

export function extractWrVid(cookie: string): string | null {
  const match = cookie.match(/(?:^|;\s*)wr_vid=([^;]+)/);
  return match?.[1] || null;
}

export function extractWrSkey(cookie: string): string | null {
  const match = cookie.match(/(?:^|;\s*)wr_skey=([^;]+)/);
  return match?.[1] || null;
}

export function getWereadAccountName(
  userInfo: { name?: string; nickName?: string },
  accountId: string,
): string {
  return userInfo.name || userInfo.nickName || `读书账号 ${accountId}`;
}
