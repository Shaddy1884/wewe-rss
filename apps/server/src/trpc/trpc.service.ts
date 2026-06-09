import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConfigurationType } from '@server/configuration';
import { statusMap } from '@server/constants';
import { PrismaService } from '@server/prisma/prisma.service';
import { TRPCError, initTRPC } from '@trpc/server';
import Axios, { AxiosInstance } from 'axios';
import { extractWrSkey, extractWrVid } from './weread-cookie.util';
import { parseWechatArticleMetadata } from './wechat-mp.util';

const WEREAD_BASE = 'https://weread.qq.com';
const WEREAD_MOBILE_BASE = 'https://i.weread.qq.com';

const WEREAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';
const WEREAD_MOBILE_UA = 'WeRead/5.3.4 (iPhone; iOS 14.1; Scale/2.00)';

export function isValidWechatArticleId(id = '') {
  return /^[A-Za-z0-9_-]{8,}$/.test(id) && !id.startsWith('MP_');
}

@Injectable()
export class TrpcService {
  trpc = initTRPC.create();
  publicProcedure = this.trpc.procedure;
  protectedProcedure = this.trpc.procedure.use(({ ctx, next }) => {
    const errorMsg = (ctx as any).errorMsg;
    if (errorMsg) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: errorMsg });
    }
    return next({ ctx });
  });
  router = this.trpc.router;
  mergeRouters = this.trpc.mergeRouters;
  request: AxiosInstance;
  updateDelayTime = 60;

  private readonly logger = new Logger(this.constructor.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.updateDelayTime =
      this.configService.get<ConfigurationType['feed']>(
        'feed',
      )!.updateDelayTime;

    this.request = Axios.create({ timeout: 15 * 1e3 });
  }

  // ========== Cookie helpers ==========

  /**
   * Make an authenticated request to WeRead's internal web API.
   * Cookie is sent directly (no relay proxy).
   */
  private async wereadGet(
    path: string,
    cookie: string,
    params?: Record<string, any>,
  ) {
    const url = `${WEREAD_BASE}${path}`;
    return this.request.get(url, {
      headers: {
        Cookie: cookie,
        'User-Agent': WEREAD_UA,
        Accept: 'application/json, text/plain, */*',
      },
      params,
    });
  }

  private async wereadMobileGet(
    path: string,
    cookie: string,
    params?: Record<string, any>,
  ) {
    const vid = extractWrVid(cookie);
    const skey = extractWrSkey(cookie);
    if (!vid || !skey) {
      throw new Error('微信读书 Cookie 缺少 wr_vid 或 wr_skey');
    }

    const url = `${WEREAD_MOBILE_BASE}${path}`;
    return this.request.get(url, {
      headers: {
        Cookie: cookie,
        Cookies: 'wr_logined=1',
        skey,
        vid,
        'User-Agent': WEREAD_MOBILE_UA,
        Accept: 'application/json, text/plain, */*',
      },
      params: {
        synckey: Math.floor(Date.now() / 1e3),
        ...params,
      },
    });
  }

  /**
   * Check if a cookie string is still valid by calling the shelf sync endpoint.
   * Returns true if the cookie works, false if 401/expired.
   */
  async validateCookie(cookie: string): Promise<boolean> {
    try {
      const res = await this.wereadGet('/web/shelf/sync', cookie, {
        userVid: '',
        synckey: 0,
      });
      const data = res.data;
      if (data && data.errcode === undefined) {
        return true;
      }
      // errcode present means the request was rejected
      const errMsg = data?.errmsg || '';
      if (errMsg.includes('登录') || errMsg.includes('过期')) {
        return false;
      }
      return !data?.errcode;
    } catch (err: any) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        return false;
      }
      this.logger.error('validateCookie error:', err.message);
      return false;
    }
  }

  // ========== Account management ==========

  private async getAvailableAccount() {
    const account = await this.prismaService.account.findMany({
      where: {
        status: statusMap.ENABLE,
      },
      take: 10,
    });

    if (!account || account.length === 0) {
      throw new Error('暂无可用读书账号!');
    }

    return account[Math.floor(Math.random() * account.length)];
  }

  // ========== Article fetching (WeRead direct API) ==========

  /**
   * Fetch one page of articles from WeRead API.
   * Uses cursor-based pagination: `offset` is the timestamp of the last article
   * from the previous page. Use `offset=0` for the most recent articles.
   *
   * Returns the articles AND the next cursor for pagination.
   */
  async getMpArticles(
    mpId: string,
    offset: number | string = 0,
    retryCount = 3,
  ): Promise<{
    articles: { id: string; title: string; picUrl: string; publishTime: number }[];
    nextOffset: number;
    hasMore: boolean;
  }> {
    const account = await this.getAvailableAccount();

    try {
      const data = await this.fetchMpArticlesData(account.token, mpId, offset);
      // Handle WeRead error responses
      if (data?.errcode || data?.errCode) {
        const errMsg = data?.errmsg || data?.errMsg || '';
        this.logger.error(
          `WeRead API error for account ${account.id}: ${errMsg}`,
        );
        if (errMsg.includes('登录') || errMsg.includes('过期')) {
          await this.prismaService.account.update({
            where: { id: account.id },
            data: { status: statusMap.INVALID },
          });
          this.logger.error(`账号（${account.id}）Cookie已过期，已标记失效`);
        }
        throw new Error(`WeRead API error: ${errMsg}`);
      }

      const reviews: any[] = data?.reviews || [];
      const articles = this.extractArticlesFromReviews(reviews);

      // Calculate next cursor for pagination
      let nextOffset = 0;
      if (reviews.length > 0) {
        const minTime = Math.min(
          ...reviews.map(
            (r: any) =>
              r.createTime ||
              r?.review?.createTime ||
              r?.review?.mpInfo?.time ||
              0,
          ),
        );
        nextOffset = minTime;
      }

      // clearAll === 1 means no more articles, < 10 reviews also means end
      const clearAll = data?.clearAll || 0;
      const hasMore = clearAll === 0 && reviews.length >= 10;

      this.logger.log(
        `getMpArticles(${mpId}) offset: ${offset} articles: ${articles.length} hasMore: ${hasMore}`,
      );

      return { articles, nextOffset, hasMore };
    } catch (err: any) {
      // HTTP 401/403 may be caused by various reasons, not necessarily cookie expiry.
      // Only log it here; the errcode-based check above handles genuine cookie expiration.
      if (err.response?.status === 401 || err.response?.status === 403) {
        this.logger.warn(
          `账号（${account.id}）收到HTTP ${err.response.status}，将在重试时切换账号`,
        );
      }

      // Handle HTTP 429 (rate limited)
      if (err.response?.status === 429) {
        this.logger.warn(
          `账号（${account.id}）被限流(HTTP 429)，将在重试时切换账号`,
        );
      }

      this.logger.error(
        `retry(${4 - retryCount}) getMpArticles error: `,
        err.message,
      );
      if (retryCount > 0) {
        // Wait briefly before retry to allow rate limits to clear
        if (err.response?.status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 5 * 1e3));
        }
        return this.getMpArticles(mpId, offset, retryCount - 1);
      } else {
        throw err;
      }
    }
  }

  private async fetchMpArticlesData(
    cookie: string,
    mpId: string,
    offset: number | string,
  ) {
    try {
      const res = await this.wereadGet('/web/mp/articles', cookie, {
        bookId: mpId,
        offset,
      });
      const data = res.data;
      const articles = this.extractArticlesFromReviews(data?.reviews || []);
      if (articles.length > 0 || !mpId.startsWith('MP_WXS_')) {
        return data;
      }
    } catch (err: any) {
      this.logger.warn(
        `web mp articles failed for ${mpId}: ${err.message}, trying mobile api`,
      );
    }

    const mobileRes = await this.wereadMobileGet('/book/articles', cookie, {
      bookId: mpId,
      count: 20,
      offset,
    });
    return mobileRes.data;
  }

  private extractArticlesFromReviews(reviews: any[]) {
    return reviews.flatMap((r: any) => {
      const subReviews: any[] = r?.subReviews || [];
      const reviewItems = subReviews.length > 0 ? subReviews : [r];
      return reviewItems.flatMap((item: any) => {
        const info = item?.review?.mpInfo || item?.mpInfo || {};
        const id = info.originalId || info.articleId || info.id || '';
        if (!isValidWechatArticleId(id)) {
          return [];
        }

        return {
          id,
          title: info.title || '',
          picUrl: info.picUrl || info.cover || '',
          publishTime: info.time || item?.review?.createTime || 0,
        };
      });
    });
  }

  async refreshMpArticlesAndUpdateFeed(mpId: string) {
    const { articles, hasMore } = await this.getMpArticles(mpId, 0);

    // Filter out articles with empty IDs (malformed responses)
    const validArticles = articles.filter((a) => isValidWechatArticleId(a.id));

    if (validArticles.length > 0) {
      let results;
      const { type } =
        this.configService.get<ConfigurationType['database']>('database')!;
      if (type === 'sqlite') {
        // sqlite3 doesn't support createMany
        const inserts = validArticles.map(
          ({ id, picUrl, publishTime, title }) =>
            this.prismaService.article.upsert({
              create: { id, mpId, picUrl, publishTime, title },
              update: {
                publishTime,
                title,
              },
              where: { id },
            }),
        );
        results = await this.prismaService.$transaction(inserts);
      } else {
        results = await (this.prismaService.article as any).createMany({
          data: validArticles.map(({ id, picUrl, publishTime, title }) => ({
            id,
            mpId,
            picUrl,
            publishTime,
            title,
          })),
          skipDuplicates: true,
        });
      }

      this.logger.debug(
        `refreshMpArticlesAndUpdateFeed create results: ${JSON.stringify(results)}`,
      );
    }

    await this.prismaService.feed.update({
      where: { id: mpId },
      data: {
        syncTime: Math.floor(Date.now() / 1e3),
      },
    });

    return { hasHistory: hasMore ? 1 : 0 };
  }

  // ========== History pagination ==========

  inProgressHistoryMp = {
    id: '',
    offset: 0 as number | string,
  };

  async getHistoryMpArticles(mpId: string) {
    if (this.inProgressHistoryMp.id === mpId) {
      this.logger.log(`getHistoryMpArticles(${mpId}) is running`);
      return;
    }

    this.inProgressHistoryMp = {
      id: mpId,
      offset: 0,
    };

    if (!this.inProgressHistoryMp.id) {
      return;
    }

    try {
      const feed = await this.prismaService.feed.findFirstOrThrow({
        where: { id: mpId },
      });

      if (feed.hasHistory === 0) {
        this.logger.log(`getHistoryMpArticles(${mpId}) has no history`);
        return;
      }

      // Start cursor from the oldest article we already have
      const oldestArticle = await this.prismaService.article.findFirst({
        where: { mpId },
        orderBy: { publishTime: 'asc' },
      });
      this.inProgressHistoryMp.offset = oldestArticle?.publishTime || 0;

      // Try up to 1000 iterations
      let i = 1e3;
      while (i-- > 0) {
        if (this.inProgressHistoryMp.id !== mpId) {
          this.logger.log(
            `getHistoryMpArticles(${mpId}) is not running, break`,
          );
          break;
        }

        const { articles, hasMore, nextOffset } = await this.getMpArticles(
          mpId,
          this.inProgressHistoryMp.offset,
        );

        // Save fetched articles to DB
        const validArticles = articles.filter((a) =>
          isValidWechatArticleId(a.id),
        );
        if (validArticles.length > 0) {
          const { type } =
            this.configService.get<ConfigurationType['database']>('database')!;
          if (type === 'sqlite') {
            const inserts = validArticles.map(
              ({ id, picUrl, publishTime, title }) =>
                this.prismaService.article.upsert({
                  create: { id, mpId, picUrl, publishTime, title },
                  update: { publishTime, title },
                  where: { id },
                }),
            );
            await this.prismaService.$transaction(inserts);
          } else {
            await (this.prismaService.article as any).createMany({
              data: validArticles.map(({ id, picUrl, publishTime, title }) => ({
                id,
                mpId,
                picUrl,
                publishTime,
                title,
              })),
              skipDuplicates: true,
            });
          }
        }

        if (!hasMore) {
          this.logger.log(
            `getHistoryMpArticles(${mpId}) has no more history, break`,
          );

          // Mark feed as fully synced
          await this.prismaService.feed.update({
            where: { id: mpId },
            data: { hasHistory: 0 },
          });
          break;
        }

        // Move cursor forward for next page; guard against stale cursor
        if (nextOffset > 0) {
          this.inProgressHistoryMp.offset = nextOffset;
        } else {
          this.logger.warn(
            `getHistoryMpArticles(${mpId}) nextOffset is 0, breaking to avoid infinite loop`,
          );
          break;
        }

        await new Promise((resolve) =>
          setTimeout(resolve, this.updateDelayTime * 1e3),
        );
      }
    } finally {
      this.inProgressHistoryMp = {
        id: '',
        offset: 0,
      };
    }
  }

  isRefreshAllMpArticlesRunning = false;

  async refreshAllMpArticlesAndUpdateFeed() {
    if (this.isRefreshAllMpArticlesRunning) {
      this.logger.log('refreshAllMpArticlesAndUpdateFeed is running');
      return;
    }
    const mps = await this.prismaService.feed.findMany({
      where: { status: statusMap.ENABLE },
    });
    this.isRefreshAllMpArticlesRunning = true;
    try {
      for (const { id } of mps) {
        try {
          await this.refreshMpArticlesAndUpdateFeed(id);
        } catch (err: any) {
          this.logger.error(
            `refreshAllMpArticlesAndUpdateFeed(${id}) error: `,
            err.message || err,
          );
        }

        await new Promise((resolve) =>
          setTimeout(resolve, this.updateDelayTime * 1e3),
        );
      }
    } finally {
      this.isRefreshAllMpArticlesRunning = false;
    }
  }

  // ========== MP Info resolution ==========

  /**
   * Resolve a WeChat MP article URL to MP (公众号) metadata.
   *
   * Strategy:
   * 1. Scrape article page and decode WeChat biz → fakeid.
   * 2. Build WeRead bookId as MP_WXS_<fakeid>.
   */
  async getMpInfo(url: string) {
    url = url.trim();

    try {
      const htmlRes = await Axios.get(url, {
        headers: { 'User-Agent': WEREAD_UA },
        timeout: 10 * 1e3,
      });
      const html: string = htmlRes.data;
      const mp = parseWechatArticleMetadata(html);

      return [
        {
          id: mp.bookId,
          cover: mp.cover,
          name: mp.name,
          intro: mp.intro,
          updateTime: Math.floor(Date.now() / 1e3),
        },
      ];
    } catch (err: any) {
      this.logger.error(`Failed to fetch article page: ${err.message}`);
      throw err.message?.includes('无法识别')
        ? err
        : new Error('无法获取文章页面，请检查链接是否正确');
    }
  }
}
