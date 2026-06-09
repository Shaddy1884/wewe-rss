import {
  Image,
  Link,
  Navbar,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
} from '@nextui-org/react';
import { ThemeSwitcher } from './ThemeSwitcher';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { appVersion } from '@web/utils/env';
import qizhiIconUrl from '@web/assets/qizhi-icon.svg';

const navbarItemLink = [
  {
    href: 'feeds',
    activePath: '/feeds',
    name: '公众号源',
  },
  {
    href: 'accounts',
    activePath: '/accounts',
    name: '账号管理',
  },
];

const Nav = () => {
  const { pathname } = useLocation();

  return (
    <Navbar isBordered>
      <NavbarBrand className="cursor-default">
        <Image
          width={28}
          alt="QZWeread RSS"
          className="mr-2"
          src={qizhiIconUrl}
        />
        <p className="font-bold text-inherit text-small ml-1">
          QZWeread RSS v{appVersion}
        </p>
      </NavbarBrand>
      <NavbarContent className="hidden sm:flex gap-4" justify="center">
        {navbarItemLink.map((item) => {
          return (
            <NavbarItem
              isActive={pathname.startsWith(item.activePath)}
              key={item.href}
            >
              <Link
                as={RouterLink}
                color="foreground"
                to={item.href}
              >
                {item.name}
              </Link>
            </NavbarItem>
          );
        })}
      </NavbarContent>
      <NavbarContent justify="end">
        <ThemeSwitcher />
      </NavbarContent>
    </Navbar>
  );
};

export default Nav;
