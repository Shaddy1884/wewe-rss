import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '@server/prisma/prisma.service';
import { statusMap } from '@server/constants';
import Axios from 'axios';
import { mergeCookies } from './weread-cookie.util';

const WEREAD_BASE = 'https://weread.qq.com';

const WEREAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';

@Injectable()
export class CookieKeepAliveService {
  private readonly logger = new Logger(this.constructor.name);

  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Every 30 minutes, ping WeRead with each enabled account's cookie
   * to trigger Set-Cookie renewal (wr_skey auto-extends on any request).
   */
  @Cron('*/30 * * * *', {
    name: 'cookieKeepAlive',
    timeZone: 'Asia/Shanghai',
  })
  async handleCookieRefresh() {
    this.logger.debug('Running cookie keep-alive check...');

    const accounts = await this.prismaService.account.findMany({
      where: { status: statusMap.ENABLE },
    });

    if (accounts.length === 0) {
      this.logger.debug('No enabled accounts to refresh.');
      return;
    }

    for (const account of accounts) {
      try {
        const res = await Axios.get(
          `${WEREAD_BASE}/web/shelf/sync`,
          {
            headers: {
              Cookie: account.token,
              'User-Agent': WEREAD_UA,
              Accept: 'application/json, text/plain, */*',
            },
            params: { userVid: '', synckey: 0 },
            timeout: 15_000,
            validateStatus: (status) => status < 500,
          },
        );

        // Check if cookie is still valid
        if (res.status === 401 || res.status === 403) {
          await this.prismaService.account.update({
            where: { id: account.id },
            data: { status: statusMap.INVALID },
          });
          this.logger.warn(
            `Account ${account.id} cookie expired (HTTP ${res.status}), marked INVALID`,
          );
          continue;
        }

        const data = res.data;
        if (data?.errcode === -2012 || data?.errCode === -2012) {
          // Login expired error code
          await this.prismaService.account.update({
            where: { id: account.id },
            data: { status: statusMap.INVALID },
          });
          this.logger.warn(
            `Account ${account.id} cookie expired (errcode -2012), marked INVALID`,
          );
          continue;
        }

        // Check for Set-Cookie headers and update if changed
        const setCookieHeaders = res.headers['set-cookie'];
        if (
          setCookieHeaders &&
          Array.isArray(setCookieHeaders) &&
          setCookieHeaders.length > 0
        ) {
          const newCookie = mergeCookies(
            account.token,
            setCookieHeaders as string[],
          );
          if (newCookie !== account.token) {
            await this.prismaService.account.update({
              where: { id: account.id },
              data: { token: newCookie },
            });
            this.logger.log(
              `Cookie refreshed for account ${account.id} (${account.name})`,
            );
          }
        }
      } catch (err: any) {
        // Network errors are logged but not fatal — will retry next cycle
        this.logger.error(
          `Cookie keep-alive error for account ${account.id}: ${err.message}`,
        );
      }

      // Small delay between accounts to avoid rate limiting
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }

    this.logger.debug(
      `Cookie keep-alive completed for ${accounts.length} accounts.`,
    );
  }

}
