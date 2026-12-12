import React, {Suspense, lazy, useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {CommandPalette} from './components/common/CommandPalette';
import {CreovaLogo} from './components/common/CreovaLogo';
import {NewProjectModal} from './components/common/NewProjectModal';
import {ShortcutsModal} from './components/common/ShortcutsModal';
import {ToastViewport} from './components/common/ToastViewport';
import {AppShell} from './components/layout/AppShell';
import {useAppStore} from './store/useAppStore';

// Lazy-load workspaces for optimal startup performance
const DashboardWorkspace = lazy(() =>
  import('./workspaces/DashboardWorkspace').then((m) => ({default: m.DashboardWorkspace}))
);
const DesignCanvasWorkspace = lazy(() =>
  import('./workspaces/DesignCanvasWorkspace').then((m) => ({default: m.DesignCanvasWorkspace}))
);
const ColorLabWorkspace = lazy(() =>
  import('./workspaces/ColorLabWorkspace').then((m) => ({default: m.ColorLabWorkspace}))
);
const GradientStudioWorkspace = lazy(() =>
  import('./workspaces/GradientStudioWorkspace').then((m) => ({default: m.GradientStudioWorkspace}))
);
const TypographyLabWorkspace = lazy(() =>
  import('./workspaces/TypographyLabWorkspace').then((m) => ({default: m.TypographyLabWorkspace}))
);
const MockupStudioWorkspace = lazy(() =>
  import('./workspaces/MockupStudioWorkspace').then((m) => ({default: m.MockupStudioWorkspace}))
);
const ProjectLibraryWorkspace = lazy(() =>
  import('./workspaces/ProjectLibraryWorkspace').then((m) => ({default: m.ProjectLibraryWorkspace}))
);
const SettingsWorkspace = lazy(() =>
  import('./workspaces/SettingsWorkspace').then((m) => ({default: m.SettingsWorkspace}))
);
const TemplatesWorkspace = lazy(() =>
  import('./workspaces/TemplatesWorkspace').then((m) => ({default: m.TemplatesWorkspace}))
);
const BrandKitWorkspace = lazy(() =>
  import('./workspaces/BrandKitWorkspace').then((m) => ({default: m.BrandKitWorkspace}))
);
const PresentationStudioWorkspace = lazy(() =>
  import('./workspaces/PresentationStudioWorkspace').then((m) => ({
    default: m.PresentationStudioWorkspace,
  }))
);

const WorkspaceSkeleton: React.FC = () => (
  <div className="mx-auto max-w-7xl space-y-5 py-4 animate-pulse">
    <div className="neu-surface h-36 rounded-3xl" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <div className="neu-surface-sm h-28 rounded-3xl" />
      <div className="neu-surface-sm h-28 rounded-3xl" />
      <div className="neu-surface-sm h-28 rounded-3xl" />
    </div>
  </div>
);

export default function App() {
  const initialized = useAppStore((s) => s.initialized);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const activeWorkspace = useAppStore((s) => s.activeWorkspace);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setShortcutsOpen = useAppStore((s) => s.setShortcutsOpen);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const addToast = useAppStore((s) => s.addToast);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);

  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    void bootstrap();
    const timer = window.setTimeout(() => setSplashDone(true), 420);
    return () => window.clearTimeout(timer);
  }, [bootstrap]);

  useEffect(() => {
    const onOfflineReady = () => {
      addToast({
        type: 'success',
        title: 'CREOVA ready for offline use',
        description: 'All core studio assets are cached locally.',
      });
    };
    const onUpdate = () => {
      addToast({
        type: 'info',
        title: 'Studio update cached',
        description: 'Reload anytime to activate the latest version.',
      });
    };
    window.addEventListener('creova-offline-ready', onOfflineReady);
    window.addEventListener('creova-sw-update', onUpdate);
    return () => {
      window.removeEventListener('creova-offline-ready', onOfflineReady);
      window.removeEventListener('creova-sw-update', onUpdate);
    };
  }, [addToast]);

  // Global keyboard shortcuts (Ctrl+K, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!useAppStore.getState().commandPaletteOpen);
        return;
      }

      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setShortcutsOpen(false);
        setNewProjectModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen, setNewProjectModalOpen, setShortcutsOpen]);

  const renderWorkspace = () => {
    switch (activeWorkspace) {
      case 'dashboard':
        return <DashboardWorkspace />;
      case 'canvas':
        return <DesignCanvasWorkspace />;
      case 'color-lab':
        return <ColorLabWorkspace />;
      case 'gradient-studio':
        return <GradientStudioWorkspace />;
      case 'typography-lab':
        return <TypographyLabWorkspace />;
      case 'mockup-studio':
        return <MockupStudioWorkspace />;
      case 'project-library':
        return <ProjectLibraryWorkspace />;
      case 'templates':
        return <TemplatesWorkspace />;
      case 'brand-kit':
        return <BrandKitWorkspace />;
      case 'presentation-studio':
        return <PresentationStudioWorkspace />;
      case 'settings':
        return <SettingsWorkspace />;
    }
  };

  return (
    <>
      <AnimatePresence>
        {(!initialized || !splashDone) && (
          <motion.div
            key="creova-splash"
            initial={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.25}}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-canvas)]"
          >
            <motion.div
              initial={{scale: 0.9, opacity: 0}}
              animate={{scale: 1, opacity: 1}}
              transition={{duration: 0.28}}
              className="neu-surface rounded-3xl p-6 flex flex-col items-center gap-3"
            >
              <CreovaLogo size={56} />
              <div className="font-display text-xl font-bold tracking-tight">CREOVA</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Create beyond imagination.
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AppShell>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeWorkspace}
            initial={reducedMotion ? false : {opacity: 0, y: 6}}
            animate={{opacity: 1, y: 0}}
            exit={reducedMotion ? undefined : {opacity: 0}}
            transition={{duration: 0.16}}
            className="h-full"
          >
            <Suspense fallback={<WorkspaceSkeleton />}>{renderWorkspace()}</Suspense>
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <CommandPalette />
      <NewProjectModal />
      <ShortcutsModal />
      <ToastViewport />
    </>
  );
}
