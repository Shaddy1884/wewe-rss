import Axios from 'axios';
import { statusMap } from '@server/constants';
import { WereadAuthService } from './weread-auth.service';

jest.mock('axios');

const mockedAxios = Axios as jest.Mocked<typeof Axios>;

describe('WereadAuthService', () => {
  const prismaService = {
    account: {
      upsert: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a login session with a WeRead confirm QR URL', async () => {
    mockedAxios.create.mockReturnValue({
      get: jest.fn().mockResolvedValue({ data: { uid: 'uid-1' }, headers: {} }),
    } as any);

    const service = new WereadAuthService(prismaService as any);
    const session = await service.createLoginSession();

    expect(session.uid).toBe('uid-1');
    expect(session.qrUrl).toBe('https://weread.qq.com/web/confirm?uid=uid-1');
    expect(session.sessionId).toBeTruthy();
  });

  it('stores an account after a successful login poll', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce({ data: { uid: 'uid-1' }, headers: {} })
      .mockResolvedValueOnce({
        data: {
          succeed: true,
          webLoginVid: 123456,
          accessToken: 'access-token',
        },
        headers: { 'set-cookie': ['wr_gid=gid-value; Path=/'] },
      })
      .mockResolvedValueOnce({
        data: {},
        headers: {},
      })
      .mockResolvedValueOnce({
        data: { name: '小明' },
        headers: {},
      });
    mockedAxios.create.mockReturnValue({ get } as any);
    prismaService.account.upsert.mockResolvedValue({
      id: '123456',
      name: '小明',
      status: statusMap.ENABLE,
    });

    const service = new WereadAuthService(prismaService as any);
    const session = await service.createLoginSession();
    const result = await service.pollLoginSession(session.sessionId);

    expect(result.status).toBe('success');
    expect(result.account?.id).toBe('123456');
    expect(prismaService.account.upsert).toHaveBeenCalledWith({
      where: { id: '123456' },
      update: {
        name: '小明',
        status: statusMap.ENABLE,
        token: 'wr_vid=123456; wr_skey=access-token; wr_gid=gid-value',
      },
      create: {
        id: '123456',
        name: '小明',
        status: statusMap.ENABLE,
        token: 'wr_vid=123456; wr_skey=access-token; wr_gid=gid-value',
      },
    });
  });
});
