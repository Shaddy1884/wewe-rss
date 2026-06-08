import {
  buildWereadCookie,
  extractWrSkey,
  extractWrVid,
  getWereadAccountName,
  mergeCookies,
} from './weread-cookie.util';

describe('weread cookie utilities', () => {
  it('overlays Set-Cookie values while preserving existing cookies', () => {
    const result = mergeCookies('wr_vid=123; wr_skey=old; wr_gid=abc', [
      'wr_skey=new; Path=/; Domain=.weread.qq.com',
      'wr_ql=0; Path=/',
    ]);

    expect(result).toBe('wr_vid=123; wr_skey=new; wr_gid=abc; wr_ql=0');
  });

  it('extracts wr_vid from a cookie string', () => {
    expect(extractWrVid('wr_skey=abc; wr_vid=987654; wr_ql=0')).toBe('987654');
  });

  it('extracts wr_skey from a cookie string', () => {
    expect(extractWrSkey('wr_vid=987654; wr_skey=abc; wr_ql=0')).toBe('abc');
  });

  it('builds the minimal WeRead login cookie from login tokens', () => {
    expect(
      buildWereadCookie({
        webLoginVid: '123456',
        accessToken: 'token-value',
      }),
    ).toBe('wr_vid=123456; wr_skey=token-value');
  });

  it('uses userInfo name before falling back to account id', () => {
    expect(getWereadAccountName({ name: '小明' }, '123456')).toBe('小明');
    expect(getWereadAccountName({}, '123456')).toBe('读书账号 123456');
  });
});
