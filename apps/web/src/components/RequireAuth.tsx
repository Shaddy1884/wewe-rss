import { Navigate, useLocation } from 'react-router-dom';
import { getAuthCode } from '@web/utils/auth';
import { enabledAuthCode } from '@web/utils/env';

export const RequireAuth: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();

  if (enabledAuthCode && !getAuthCode()) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  return children;
};
