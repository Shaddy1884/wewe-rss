import { Button, Input } from '@nextui-org/react';
import { setAuthCode } from '@web/utils/auth';
import { enabledAuthCode } from '@web/utils/env';
import { FormEvent, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

type LoginLocationState = {
  from?: {
    pathname?: string;
  };
};

const LoginPage = () => {
  const [codeValue, setCodeValue] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;
  const from = locationState?.from?.pathname || '/';

  useEffect(() => {
    setAuthCode(null);
    if (!enabledAuthCode) {
      navigate(from, { replace: true });
    }
  }, [from, navigate]);

  const handleSubmit = (ev?: FormEvent<HTMLFormElement>) => {
    ev?.preventDefault();
    const trimmedCode = codeValue.trim();
    if (!trimmedCode) {
      return;
    }

    setAuthCode(trimmedCode);
    navigate(from, { replace: true });
  };

  return (
    <form
      className="m-auto mt-[10vh] flex w-full max-w-sm flex-col gap-4 rounded-large bg-content1 px-8 pb-10 pt-6 shadow-small"
      onSubmit={handleSubmit}
    >
      <Input
        value={codeValue}
        onValueChange={setCodeValue}
        label="AuthCode"
        placeholder="请输入auth code"
      />
      <Button
        color="primary"
        type="submit"
        isDisabled={!codeValue.trim()}
      >
        确认
      </Button>
    </form>
  );
};

export default LoginPage;
