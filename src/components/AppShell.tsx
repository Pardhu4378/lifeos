import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Compass,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Monitor,
  Settings,
  X,
} from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import type { NavSection } from '../types';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Command Centre', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'mentor', label: 'AI Mentor', shortLabel: 'Mentor', icon: MessageSquareText },
  { id: 'schedule', label: 'Daily Schedule', shortLabel: 'Schedule', icon: CalendarClock },
  { id: 'tasks', label: 'Tasks & Deadlines', shortLabel: 'Tasks', icon: CheckSquare },
  { id: 'tutor', label: 'AI Tutor', shortLabel: 'Tutor', icon: BookOpen },
  { id: 'screentime', label: 'Screen Time', shortLabel: 'Screen', icon: Monitor },
  { id: 'career', label: 'Career Roadmap', shortLabel: 'Career', icon: Compass },
  { id: 'analytics', label: 'Behaviour Analytics', shortLabel: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_IDS: NavSection[] = ['dashboard', 'schedule', 'tasks', 'mentor'];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeSection, setActiveSection, profile, user, toast, dismissToast, evaluatingTaskIds } =
    useLifeOS();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentItem = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];

  const handleSelect = (id: NavSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#0B0D12] text-[#F1F3F9]">
      {/* Desktop Sidebar (248px) */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-[#232838] bg-[#0D1017] lg:flex">
        <div className="flex h-16 items-center border-b border-[#232838] px-6">
          <span className="font-display text-lg font-bold tracking-tight text-[#F1F3F9]">
            LIFEOS
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#181C28] text-[#F1F3F9]'
                        : 'text-[#9CA4BA] hover:bg-[#141822] hover:text-[#F1F3F9]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-indigo-400' : 'text-[#6E7790]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-3 border-t border-[#232838] p-4">
          {evaluatingTaskIds.length > 0 && (
            <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-200">
              Auditing {evaluatingTaskIds.length} evidence submission{evaluatingTaskIds.length > 1 ? 's' : ''}...
            </div>
          )}
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#F1F3F9]">
                {profile?.displayName || user?.displayName || 'User'}
              </p>
              <p className="truncate text-[11px] text-[#6E7790]">
                {profile?.strictness || 'Strict'} mentor
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar (52px) */}
        <header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-[#232838] bg-[#0B0D12]/90 px-4 backdrop-blur-md lg:hidden">
          <span className="font-display text-sm font-bold tracking-tight text-[#F1F3F9] whitespace-nowrap shrink-0">
            LIFEOS
          </span>
          <span className="truncate px-3 text-sm font-medium text-[#9CA4BA]">
            {currentItem.label}
          </span>
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#9CA4BA] hover:text-[#F1F3F9]"
            aria-label="Open all modules"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (56px, total sticky 108px <= 15% of 844px viewport) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#232838] bg-[#0D1017]/95 backdrop-blur-md pb-safe lg:hidden">
        <div className="grid h-14 grid-cols-5 items-center">
          {MOBILE_PRIMARY_IDS.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = activeSection === id;
            return (
              <button
                key={id}
                onClick={() => handleSelect(id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-indigo-400' : 'text-[#6E7790]'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="text-[10px] font-medium leading-none">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[#6E7790]"
          >
            <Menu className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-medium leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Drawer for Remaining Modules */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm lg:hidden">
          <div className="flex h-full w-72 flex-col border-l border-[#232838] bg-[#0D1017] p-4">
            <div className="flex items-center justify-between border-b border-[#232838] pb-3">
              <span className="font-display text-sm font-semibold text-[#F1F3F9]">All Modules</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#9CA4BA]"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="mt-3 flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => handleSelect(item.id)}
                      className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium ${
                        active ? 'bg-[#181C28] text-[#F1F3F9]' : 'text-[#9CA4BA]'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? 'text-indigo-400' : 'text-[#6E7790]'}`} />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-[#232838] pt-3">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 top-16 z-50 flex max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed shadow-lg lg:top-5 ${
            toast.tone === 'success'
              ? 'border-emerald-500/40 bg-[#0F1E18] text-emerald-100'
              : toast.tone === 'warning'
                ? 'border-amber-500/40 bg-[#1F1A0F] text-amber-100'
                : toast.tone === 'error'
                  ? 'border-red-500/40 bg-[#211112] text-red-100'
                  : 'border-indigo-500/40 bg-[#151829] text-indigo-100'
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          <button
            onClick={dismissToast}
            className="shrink-0 text-current opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
