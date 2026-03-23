'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Server, GitBranch, Activity,
  Settings, ChevronRight, Shield,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useCurrentUser } from '@/hooks/useCurrentUser';

const navItems = [
  { href: '/dashboard',     label: 'Dashboard',     icon: LayoutDashboard },
  { href: '/environments',  label: 'Environments',  icon: Server },
  { href: '/operations',    label: 'Operations',    icon: Activity },
];

const settingsItems = [
  { href: '/settings/providers', label: 'Providers',  icon: Shield },
  { href: '/settings/audit',     label: 'Audit Log',  icon: GitBranch },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useCurrentUser();

  const isActive = (href: string) => pathname.startsWith(href);

  return (
    <aside className="w-56 flex-shrink-0 flex flex-col bg-gray-950 border-r border-gray-800 h-full">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-brand-600 flex items-center justify-center flex-shrink-0">
            <ChevronRight className="w-3.5 h-3.5 text-white" strokeWidth={3} />
          </div>
          <span className="text-sm font-semibold text-gray-100 tracking-tight">mxdev</span>
        </div>
      </div>

      {/* Main nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {navItems.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors',
              isActive(href)
                ? 'bg-gray-800 text-gray-100'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900',
            )}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
            {label}
          </Link>
        ))}

        {/* Settings section */}
        <div className="pt-4 pb-1 px-2.5">
          <p className="text-[10px] font-semibold text-gray-600 uppercase tracking-wider">Settings</p>
        </div>
        {settingsItems.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors',
              isActive(href)
                ? 'bg-gray-800 text-gray-100'
                : 'text-gray-400 hover:text-gray-200 hover:bg-gray-900',
            )}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      {/* User footer */}
      <div className="px-3 py-3 border-t border-gray-800">
        <div className="flex items-center gap-2.5 px-1.5 py-1">
          <div className="w-6 h-6 rounded-full bg-gray-700 flex items-center justify-center text-[10px] text-gray-300 font-medium flex-shrink-0">
            {user?.name?.charAt(0).toUpperCase() ?? '?'}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-gray-300 font-medium truncate">{user?.name ?? '—'}</p>
            <p className="text-[10px] text-gray-500 truncate">{user?.role ?? ''}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
