import { Injectable, Logger } from '@nestjs/common';
import { statusMap } from '@server/constants';
import { PrismaService } from '@server/prisma/prisma.service';
import Axios, { AxiosInstance } from 'axios';
import { randomUUID } from 'crypto';
import {
  buildWereadCookie,
  extractWrVid,
  getWereadAccountName,
  mergeCookies,
} from './weread-cookie.util';

const WEREAD_BASE = 'https://weread.qq.com';
const LOGIN_SESSION_TTL = 5 * 60 * 1e3;

const WEREAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';

type LoginSession = {
  uid: string;
  cookie: string;
  createdAt: number;
  expiresAt: number;
};

type WereadLoginInfo = {
  succeed?: boolean;
  logicCode?: string;
  accessToken?: string;
  webLoginVid?: string | number;
};

export type WereadLoginPollResult =
  | { status: 'waiting' }
  | { status: 'need_otp' }
  | { status: 'expired'; message: string }
  | { status: 'failed'; message: string }
  | {
      status: 'success';
      account: {
        id: string;
        name: string;
        status: number;
      };
    };

@Injectable()
export class WereadAuthService {
  private readonly logger = new Logger(this.constructor.name);
  private readonly request: AxiosInstance;
  private readonly sessions = new Map<string, LoginSession>();

  constructor(private readonly prismaService: PrismaService) {
    this.request = Axios.create({
      baseURL: WEREAD_BASE,
      timeout: 65 * 1e3,
      headers: {
        'User-Agent': WEREAD_UA,
        Accept: 'application/json, text/plain, */*',
      },
    });
  }

  async createLoginSession() {
    const res = await this.request.get('/api/auth/getLoginUid');
    const uid = res.data?.uid;
    if (!uid || typeof uid !== 'string') {
      throw new Error('微信读书登录二维码创建失败');
    }

    const sessionId = randomUUID();
    const expiresAt = Date.now() + LOGIN_SESSION_TTL;
    const cookie = mergeCookies('', this.getSetCookieHeaders(res.headers));
    this.sessions.set(sessionId, {
      uid,
      cookie,
      createdAt: Date.now(),
      expiresAt,
    });

    return {
      sessionId,
      uid,
      qrUrl: `${WEREAD_BASE}/web/confirm?uid=${encodeURIComponent(uid)}`,
      expiresAt,
    };
  }

  async pollLoginSession(
    sessionId: string,
    otp = '',
  ): Promise<WereadLoginPollResult> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { status: 'expired', message: '登录会话不存在或已过期' };
    }
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(sessionId);
      return { status: 'expired', message: '二维码已过期，请刷新后重试' };
    }

    const res = await this.request.get<WereadLoginInfo>('/api/auth/getLoginInfo', {
      params: { uid: session.uid, otp },
      headers: session.cookie ? { Cookie: session.cookie } : undefined,
    });
    session.cookie = mergeCookies(
      session.cookie,
      this.getSetCookieHeaders(res.headers),
    );

    const data = res.data || {};
    if (data.succeed && data.accessToken && data.webLoginVid) {
      const account = await this.persistAccount(data, session.cookie);
      this.sessions.delete(sessionId);
      return { status: 'success', account };
    }

    switch (data.logicCode) {
      case 'NEED_OTP':
        return { status: 'need_otp' };
      case 'LOGIN_TIMEOUT':
      case 'OTP_EXPIRED':
        this.sessions.delete(sessionId);
        return { status: 'expired', message: '二维码或验证码已过期' };
      case 'OTP_NOT_MATCH':
        return { status: 'failed', message: '验证码错误' };
      default:
        return { status: 'waiting' };
    }
  }

  private async persistAccount(data: WereadLoginInfo, sessionCookie: string) {
    const loginCookie = buildWereadCookie({
      webLoginVid: data.webLoginVid!,
      accessToken: data.accessToken!,
    });
    const token = mergeCookies(
      loginCookie,
      sessionCookie.split(';').map((part) => part.trim()),
    );
    const id = extractWrVid(token) || String(data.webLoginVid);

    await this.validateLoginCookie(token);
    const userInfo = await this.getUserInfo(id, token, data.accessToken!);
    const name = getWereadAccountName(userInfo, id);

    const account = await this.prismaService.account.upsert({
      where: { id },
      update: {
        name,
        status: statusMap.ENABLE,
        token,
      },
      create: {
        id,
        name,
        status: statusMap.ENABLE,
        token,
      },
    });

    return {
      id: account.id,
      name: account.name,
      status: account.status,
    };
  }

  private async validateLoginCookie(cookie: string) {
    const res = await this.request.get('/web/shelf/sync', {
      headers: { Cookie: cookie },
      params: { userVid: '', synckey: 0 },
    });
    if (res.data?.errcode || res.data?.errCode) {
      throw new Error(res.data?.errmsg || res.data?.errMsg || '登录验证失败');
    }
  }

  private async getUserInfo(id: string, cookie: string, skey: string) {
    try {
      const res = await this.request.get('/api/userInfo', {
        headers: {
          Cookie: cookie,
          'x-vid': id,
          'x-skey': skey,
        },
        params: { userVid: id },
      });
      return res.data || {};
    } catch (err: any) {
      this.logger.warn(`getUserInfo failed after login: ${err.message}`);
      return {};
    }
  }

  private getSetCookieHeaders(headers: any): string[] {
    const setCookie = headers?.['set-cookie'];
    if (!setCookie) {
      return [];
    }
    return Array.isArray(setCookie) ? setCookie : [setCookie];
  }
}
