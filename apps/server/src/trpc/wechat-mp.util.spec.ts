import {
  buildWereadMpBookId,
  decodeWechatBizToFakeId,
  parseWechatArticleMetadata,
} from './wechat-mp.util';

describe('wechat mp utilities', () => {
  it('decodes WeChat biz into fakeid and builds WeRead MP bookId', () => {
    expect(decodeWechatBizToFakeId('MzYyMzMzMjc5Ng==')).toBe('3623332796');
    expect(buildWereadMpBookId('3623332796')).toBe('MP_WXS_3623332796');
  });

  it('uses the public account nickname before article author metadata', () => {
    const metadata = parseWechatArticleMetadata(`
      <meta property="og:image" content="https://example.com/cover.jpg" />
      <meta property="og:description" content="今日共发现4个安全漏洞" />
      <meta property="og:article:author" content="领个羊" />
      <script>
        var biz = "MzYyMzMzMjc5Ng==" || "";
        var nickname = htmlDecode("漏洞小助手");
      </script>
    `);

    expect(metadata).toEqual({
      biz: 'MzYyMzMzMjc5Ng==',
      fakeId: '3623332796',
      bookId: 'MP_WXS_3623332796',
      name: '漏洞小助手',
      cover: 'https://example.com/cover.jpg',
      intro: '今日共发现4个安全漏洞',
    });
  });
});
