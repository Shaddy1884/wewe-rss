import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  Button,
  useDisclosure,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Chip,
  Divider,
  Textarea,
  Link,
} from '@nextui-org/react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { PlusIcon } from '@web/components/PlusIcon';
import dayjs from 'dayjs';
import { StatusDropdown } from '@web/components/StatusDropdown';
import { trpc } from '@web/utils/trpc';
import { statusMap } from '@web/constants';
import { useCallback, useEffect, useRef, useState } from 'react';

type LoginSession = {
  sessionId: string;
  uid: string;
  qrUrl: string;
  expiresAt: number;
};

const AccountPage = () => {
  const { isOpen, onOpen, onClose, onOpenChange } = useDisclosure();
  const [cookie, setCookie] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [loginSession, setLoginSession] = useState<LoginSession | null>(null);
  const [loginStatus, setLoginStatus] = useState('正在生成登录二维码...');
  const [otp, setOtp] = useState('');
  const [showManualCookie, setShowManualCookie] = useState(false);
  const autoCreateLoginSessionRef = useRef(false);

  const { refetch, data, isFetching } = trpc.account.list.useQuery({});

  const { mutateAsync: updateAccount } = trpc.account.edit.useMutation({});

  const { mutateAsync: deleteAccount } = trpc.account.delete.useMutation({});

  const { mutateAsync: addAccount } = trpc.account.add.useMutation({});

  const { mutateAsync: validateCookie } =
    trpc.platform.validateCookie.useMutation();
  const {
    mutateAsync: createWereadLoginSession,
    isLoading: isCreatingLoginSession,
  } = trpc.account.createWereadLoginSession.useMutation({});
  const { mutateAsync: pollWereadLoginSession } =
    trpc.account.pollWereadLoginSession.useMutation({});

  useEffect(() => {
    if (!isOpen || !loginSession) {
      return;
    }

    let stopped = false;
    let timer: number | undefined;

    const poll = async () => {
      if (stopped) {
        return;
      }
      try {
        const result = await pollWereadLoginSession({
          sessionId: loginSession.sessionId,
          otp,
        });

        if (result.status === 'success') {
          stopped = true;
          toast.success('扫码登录成功', {
            description: `账号 ${result.account.name} 已添加`,
          });
          setLoginStatus('登录成功');
          setLoginSession(null);
          setOtp('');
          onClose();
          refetch();
          return;
        }

        if (result.status === 'need_otp') {
          setLoginStatus('需要输入微信读书双重认证验证码');
          return;
        }

        if (result.status === 'expired' || result.status === 'failed') {
          stopped = true;
          setLoginStatus(result.message);
          return;
        }

        setLoginStatus('等待微信扫码确认...');
        timer = window.setTimeout(poll, 1e3);
      } catch (err: any) {
        stopped = true;
        setLoginStatus(err?.message || '扫码登录失败');
      }
    };

    poll();

    return () => {
      stopped = true;
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [isOpen, loginSession, otp, onClose, pollWereadLoginSession, refetch]);

  const handleCreateLoginSession = useCallback(async () => {
    setLoginStatus('正在生成登录二维码...');
    setOtp('');
    try {
      const session = await createWereadLoginSession();
      setLoginSession(session);
      setLoginStatus('请使用微信扫一扫确认登录微信读书');
    } catch (err: any) {
      setLoginStatus(err?.message || '二维码生成失败');
    }
  }, [createWereadLoginSession]);

  useEffect(() => {
    if (!isOpen) {
      autoCreateLoginSessionRef.current = false;
      return;
    }

    if (loginSession || autoCreateLoginSessionRef.current) {
      return;
    }

    autoCreateLoginSessionRef.current = true;
    handleCreateLoginSession();
  }, [handleCreateLoginSession, isOpen, loginSession]);

  const handleAddAccount = async () => {
    if (!cookie.trim()) {
      toast.error('请输入微信读书Cookie');
      return;
    }

    setIsValidating(true);
    try {
      const result = await validateCookie({ cookie: cookie.trim() });
      if (result.valid) {
        // Extract account ID from wr_vid cookie
        const vidMatch = cookie.match(/(?:^|;\s*)wr_vid=(\d+)/);
        const id = vidMatch?.[1] || `manual_${Date.now()}`;
        const name = `读书账号 ${id.slice(0, 6)}`;

        await addAccount({
          id,
          name: decodeURIComponent(name),
          token: cookie.trim(),
          status: 1,
        });

        onClose();
        setCookie('');
        toast.success('添加成功', {
          description: `账号已添加并验证通过`,
        });
        refetch();
      }
    } catch (err: any) {
      toast.error('Cookie验证失败', {
        description: err?.message || 'Cookie已失效，请重新获取',
      });
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between m-4">
        <div className="font-bold">共{data?.items.length || 0}个账号</div>
        <Button
          onPress={() => {
            setCookie('');
            setLoginSession(null);
            setLoginStatus('正在生成登录二维码...');
            setOtp('');
            setShowManualCookie(false);
            autoCreateLoginSessionRef.current = false;
            onOpen();
          }}
          size="sm"
          color="primary"
          endContent={<PlusIcon />}
        >
          添加读书账号
        </Button>
      </div>
      <Table aria-label="Example static collection table">
        <TableHeader>
          <TableColumn>ID</TableColumn>
          <TableColumn>用户名</TableColumn>
          <TableColumn>状态</TableColumn>
          <TableColumn>更新时间</TableColumn>
          <TableColumn>操作</TableColumn>
        </TableHeader>
        <TableBody
          emptyContent={<div className="m-auto text-center">暂无数据</div>}
          isLoading={isFetching}
          loadingContent={<Spinner />}
        >
          {data?.items.map((item) => {
            const isBlocked = data?.blocks.includes(item.id);

            return (
              <TableRow key={item.id}>
                <TableCell>{item.id}</TableCell>
                <TableCell>{item.name}</TableCell>
                <TableCell>
                  {isBlocked ? (
                    <Chip className="capitalize" size="sm" variant="flat">
                      今日小黑屋
                    </Chip>
                  ) : (
                    <Chip
                      className="capitalize"
                      color={statusMap[item.status].color}
                      size="sm"
                      variant="flat"
                    >
                      {statusMap[item.status].label}
                    </Chip>
                  )}
                </TableCell>
                <TableCell>
                  {dayjs(item.updatedAt).format('YYYY-MM-DD')}
                </TableCell>
                <TableCell className="flex gap-2">
                  <StatusDropdown
                    value={item.status}
                    onChange={(value) => {
                      updateAccount({
                        id: item.id,
                        data: { status: value },
                      }).then(() => {
                        toast.success('更新成功!');
                        refetch();
                      });
                    }}
                  ></StatusDropdown>

                  <Button
                    size="sm"
                    color="danger"
                    onPress={() => {
                      deleteAccount(item.id).then(() => {
                        toast.success('删除成功!');
                        refetch();
                      });
                    }}
                  >
                    删除
                  </Button>
                </TableCell>
              </TableRow>
            );
          }) || []}
        </TableBody>
      </Table>

      <Modal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      >
        <ModalContent>
          {() => (
            <>
              <ModalHeader className="flex flex-col gap-1">添加读书账号</ModalHeader>
              <ModalBody className="pb-6">
                <div className="flex flex-col items-center gap-4">
                  {loginSession ? (
                    <>
                      <QRCodeSVG
                        value={loginSession.qrUrl}
                        size={172}
                        includeMargin
                        aria-label="微信读书登录二维码"
                      />
                      <Link
                        href={loginSession.qrUrl}
                        target="_blank"
                        size="sm"
                        underline="always"
                      >
                        二维码无法显示时，打开确认链接
                      </Link>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      {isCreatingLoginSession && <Spinner size="sm" />}
                      {isCreatingLoginSession ? '正在生成登录二维码...' : loginStatus}
                    </div>
                  )}
                  {loginSession && (
                    <div className="text-sm text-gray-500">{loginStatus}</div>
                  )}
                  {loginStatus.includes('验证码') && (
                    <Textarea
                      label="双重认证验证码"
                      placeholder="输入微信读书发送的验证码"
                      value={otp}
                      onValueChange={setOtp}
                      minRows={1}
                      maxRows={1}
                      variant="bordered"
                    />
                  )}
                </div>

                <Divider />

                <Button
                  variant="light"
                  size="sm"
                  onPress={() => setShowManualCookie((v) => !v)}
                >
                  {showManualCookie ? '隐藏手动 Cookie 方式' : '使用手动 Cookie 方式'}
                </Button>

                {showManualCookie && (
                  <>
                    <div className="text-sm text-gray-500 space-y-2">
                      <p className="font-medium">手动 Cookie 备用方式：</p>
                      <ol className="list-decimal list-inside space-y-1 text-xs">
                        <li>
                          在Chrome/Edge中打开{' '}
                          <Link
                            href="https://weread.qq.com"
                            target="_blank"
                            size="sm"
                            underline="always"
                          >
                            https://weread.qq.com
                          </Link>{' '}
                          并扫码登录
                        </li>
                        <li>
                          按 F12 → Application → Cookies → weread.qq.com
                        </li>
                        <li>
                          复制关键字段，按以下格式拼接：
                          <br />
                          <code className="text-xs bg-gray-100 px-1 py-0.5 rounded break-all">
                            wr_skey=xxx; wr_vid=123456; wr_ql=0; wr_gid=xxx
                          </code>
                        </li>
                      </ol>
                    </div>

                    <Textarea
                      label="Cookie字符串"
                      placeholder="wr_skey=xxx; wr_vid=123456; wr_ql=0; ..."
                      value={cookie}
                      onValueChange={setCookie}
                      minRows={3}
                      maxRows={6}
                      variant="bordered"
                      description="粘贴从浏览器复制的微信读书Cookie"
                    />
                  </>
                )}

                <div className="flex gap-2 justify-end">
                  <Button
                    color="default"
                    variant="flat"
                    onPress={() => {
                      onClose();
                    }}
                  >
                    取消
                  </Button>
                  <Button
                    color="primary"
                    onPress={handleAddAccount}
                    isLoading={isValidating}
                    isDisabled={!showManualCookie || !cookie.trim()}
                  >
                    {isValidating ? '验证中...' : '验证并添加'}
                  </Button>
                </div>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
};

export default AccountPage;
