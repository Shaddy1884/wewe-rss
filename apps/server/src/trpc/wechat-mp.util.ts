import { load } from 'cheerio';

export type WechatMpMetadata = {
  biz: string;
  fakeId: string;
  bookId: string;
  name: string;
  cover: string;
  intro: string;
};

function decodeHtml(value = '') {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractBiz(html: string) {
  return (
    html.match(/\bvar\s+biz\s*=\s*"([^"]+)"/)?.[1] ||
    html.match(/\bbiz\s*:\s*"([^"]+)"/)?.[1] ||
    html.match(/\bappuin\s*=\s*""\s*\|\|\s*"([^"]+)"/)?.[1] ||
    ''
  );
}

function extractNickname(html: string) {
  return (
    html.match(/\bvar\s+nickname\s*=\s*htmlDecode\("([^"]+)"\)/)?.[1] ||
    html.match(/\bvar\s+nickname\s*=\s*"([^"]+)"/)?.[1] ||
    ''
  );
}

export function decodeWechatBizToFakeId(biz: string) {
  try {
    const fakeId = Buffer.from(biz, 'base64').toString('utf8');
    return /^\d+$/.test(fakeId) ? fakeId : '';
  } catch {
    return '';
  }
}

export function buildWereadMpBookId(fakeId: string) {
  return `MP_WXS_${fakeId}`;
}

export function parseWechatArticleMetadata(html: string): WechatMpMetadata {
  const $ = load(html, { decodeEntities: false });
  const biz = extractBiz(html);
  const fakeId = decodeWechatBizToFakeId(biz);

  const name = decodeHtml(
    extractNickname(html) ||
      $('.rich_media_meta_nickname').first().text() ||
      $('meta[property="og:article:author"]').attr('content') ||
      '',
  );
  const cover = decodeHtml($('meta[property="og:image"]').attr('content') || '');
  const intro = decodeHtml(
    $('meta[property="og:description"]').attr('content') || '',
  );

  if (!fakeId || !name) {
    throw new Error('无法识别公众号信息，请检查链接是否正确');
  }

  return {
    biz,
    fakeId,
    bookId: buildWereadMpBookId(fakeId),
    name,
    cover,
    intro,
  };
}
