import { isValidWechatArticleId } from './trpc.service';

describe('isValidWechatArticleId', () => {
  it('accepts WeChat article ids and rejects public account ids', () => {
    expect(isValidWechatArticleId('mI208IJ7AeOYuFx2be85sA')).toBe(true);
    expect(isValidWechatArticleId('tqkLrk1Y0I_o3fVdowvT9Q')).toBe(true);
    expect(isValidWechatArticleId('MP_WXS_3948375590')).toBe(false);
    expect(isValidWechatArticleId('')).toBe(false);
  });
});
