import { Toaster } from 'sonner';
import { Outlet, useLocation } from 'react-router-dom';

import Nav from '../components/Nav';

export function BaseLayout() {
  const { pathname } = useLocation();
  const isLoginPage = pathname === '/login';

  return (
    <div>
      <main className="h-screen overflow-hidden">
        {!isLoginPage && <Nav></Nav>}
        <div
          className={
            isLoginPage
              ? 'h-screen max-w-[1280px] mx-auto pb-6'
              : 'h-[calc(100vh-64px)] max-w-[1280px] mx-auto pb-6'
          }
        >
          <Outlet />
        </div>
      </main>
      <Toaster richColors position="top-right" />
    </div>
  );
}
