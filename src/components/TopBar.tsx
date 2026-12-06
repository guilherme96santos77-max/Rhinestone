import React from 'react';

export type MainTab = 'studio' | 'projects' | 'deployments' | 'docs';

interface TopBarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  onOpenDeploy: () => void;
  canDeploy: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenDeploy,
  canDeploy,
}) => {
  const navItems: Array<{ id: MainTab; label: string }> = [
    { id: 'studio', label: 'Estúdio' },
    { id: 'projects', label: 'Projetos' },
    { id: 'deployments', label: 'Publicações' },
    { id: 'docs', label: 'Cloud Run' },
  ];

  return (
    <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B0F17] px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-line Brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('studio')}
        className="flex items-center gap-2.5 text-slate-900 dark:text-slate-50 font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-md"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-red-600 dark:text-red-500 shrink-0"
        >
          <path
            d="M12 2L20.5 8.5L17 20H7L3.5 8.5L12 2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M3.5 8.5H20.5M12 2L8.5 8.5L12 20L15.5 8.5L12 2Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
        <span>Rhinestone</span>
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav className="hidden md:flex items-center gap-6" aria-label="Navegação principal">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded ${
                isActive
                  ? 'text-slate-950 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-red-600 dark:bg-red-500" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenDeploy}
          disabled={!canDeploy}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B0F17]"
        >
          Publicar no Cloud Run
        </button>
      </div>
    </header>
  );
};
