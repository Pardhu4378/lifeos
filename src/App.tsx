import React from 'react';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AnalyticsModule } from './components/modules/AnalyticsModule';
import { CareerModule } from './components/modules/CareerModule';
import { CommandCentre } from './components/modules/CommandCentre';
import { MentorChatModule } from './components/modules/MentorChatModule';
import { ScheduleModule } from './components/modules/ScheduleModule';
import { ScreenTimeModule } from './components/modules/ScreenTimeModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { TasksModule } from './components/modules/TasksModule';
import { TutorModule } from './components/modules/TutorModule';
import { LifeOSProvider, useLifeOS } from './context/LifeOSContext';

const LifeOSRouter: React.FC = () => {
  const { authReady, user, profile, profileLoading, activeSection } = useLifeOS();

  if (!authReady || (user && profileLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D12] text-[#F1F3F9]">
        <div className="text-center">
          <div className="font-display text-lg font-bold tracking-tight">LIFEOS</div>
          <p className="mt-2 text-xs text-[#6E7790]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (!profile || !profile.onboardingCompleted) {
    return <OnboardingWizard />;
  }

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <CommandCentre />;
      case 'mentor':
        return <MentorChatModule />;
      case 'schedule':
        return <ScheduleModule />;
      case 'tasks':
        return <TasksModule />;
      case 'tutor':
        return <TutorModule />;
      case 'screentime':
        return <ScreenTimeModule />;
      case 'career':
        return <CareerModule />;
      case 'analytics':
        return <AnalyticsModule />;
      case 'settings':
        return <SettingsModule />;
      default:
        return <CommandCentre />;
    }
  };

  return <AppShell>{renderSection()}</AppShell>;
};

export default function App() {
  return (
    <ErrorBoundary>
      <LifeOSProvider>
        <LifeOSRouter />
      </LifeOSProvider>
    </ErrorBoundary>
  );
}
