import { FolderSync, Layers, Package, Plus } from 'lucide-react';
import type { ActiveTab } from '../types/order';

interface TopNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenAddModal: () => void;
  selectedCount: number;
  connectedFolderName?: string;
}

export function TopNav({
  activeTab,
  onSelectTab,
  onOpenAddModal,
  selectedCount,
  connectedFolderName,
}: TopNavProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Package; badge?: string }> = [
    { id: 'orders', label: 'Pesanan', icon: Package },
    {
      id: 'print_a4',
      label: 'Print A4',
      icon: Layers,
      badge: selectedCount > 0 ? String(selectedCount) : undefined,
    },
    {
      id: 'local_folder',
      label: connectedFolderName ? `Folder: ${connectedFolderName}` : 'Folder Lokal',
      icon: FolderSync,
    },
  ];

  return (
    <header className="no-print bg-[#121316] text-white px-4 sm:px-7 pt-3.5 sm:pt-4 pb-0 rounded-t-[24px] flex flex-wrap md:flex-nowrap items-center justify-between gap-3 sm:gap-8">
      {/* Zone 1: Single-line Brand Wordmark */}
      <div className="flex items-center pb-2 md:pb-4 shrink-0">
        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DCF442] rounded cursor-pointer"
        >
          totetales
        </button>
      </div>

      {/* Zone 3 on mobile moves to top-right alongside logo; on md+ stays at end */}
      <div className="pb-2 md:pb-4 shrink-0 md:order-3">
        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 bg-[#DCF442] hover:bg-[#d2ec32] active:scale-[0.98] text-[#121316] text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Tambah Pesanan</span>
        </button>
      </div>

      {/* Zone 2: Concise Single-line Navigation Tabs */}
      <nav
        aria-label="Navigasi Utama"
        className="w-full md:w-auto md:order-2 flex items-end justify-between md:justify-center gap-1 sm:gap-2 overflow-x-auto"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium rounded-t-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#DCF442] ${
                isActive
                  ? 'bg-white text-[#121316] font-semibold'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10 mb-1 sm:mb-1.5 rounded-xl'
              }`}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[140px]">{item.label}</span>
              {item.badge && (
                <span
                  className={`tabular-nums text-[11px] sm:text-xs font-semibold px-1.5 py-0.5 rounded ${
                    isActive ? 'bg-[#121316] text-white' : 'bg-[#DCF442] text-[#121316]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
