import React, { useEffect, useState } from 'react';
import { Film, Search, Heart, Home, Menu, X, Trophy, User as UserIcon, Sparkles, Download, Smartphone, Clapperboard } from 'lucide-react';
import { getFavorites } from '../services/storage';
import { subscribeToAuth } from '../services/auth';
import { User } from 'firebase/auth';
import { PWAInstallButton } from './PWAInstallButton';
import { NotificationCenter } from './NotificationCenter';

interface NavbarProps {
  activePage: 'home' | 'movies' | 'tvshows' | 'downloader' | 'football' | 'search' | 'favorites' | 'movie' | 'auth' | 'admin' | 'ai' | 'adult';
  onNavigate: (page: 'home' | 'movies' | 'tvshows' | 'downloader' | 'football' | 'search' | 'favorites' | 'auth' | 'admin' | 'ai' | 'adult') => void;
  onOpenSearch?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activePage, onNavigate, onOpenSearch }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [favCount, setFavCount] = useState(0);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToAuth(setCurrentUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const updateCount = () => setFavCount(getFavorites().length);
    updateCount();
    window.addEventListener('bmw_favorites_updated', updateCount);
    return () => window.removeEventListener('bmw_favorites_updated', updateCount);
  }, []);

  const links = [
    { id: 'home' as const, label: 'Home', icon: Home },
    { id: 'movies' as const, label: 'Movies', icon: Film },
    { id: 'tvshows' as const, label: 'TV Shows', icon: Clapperboard },
    { id: 'football' as const, label: 'Football', icon: Trophy },
    { id: 'downloader' as const, label: 'Downloader', icon: Download },
    { id: 'ai' as const, label: 'AI Studio', icon: Sparkles },
    { id: 'adult' as const, label: 'App Premium', icon: Smartphone },
    { id: 'favorites' as const, label: 'My List', icon: Heart, count: favCount },
  ];

  const go = (page: typeof links[number]['id'] | 'search' | 'auth') => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const sidebar = (mobile = false) => (
    <div className="flex h-full flex-col px-3 py-4">
      <div className="flex items-center justify-between px-2 pb-7">
        <button onClick={() => go('home')} className="flex items-center gap-3 text-left">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e86b3b] text-lg font-black text-white shadow-lg shadow-orange-950/30">B</span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-[#f3f0eb]">BMW CINEMA</span>
            <span className="mt-0.5 block text-[10px] uppercase tracking-[.18em] text-[#77736f]">Your movie space</span>
          </span>
        </button>
        {mobile && <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-2 text-[#aaa39b] hover:bg-[#292827]" aria-label="Close menu"><X size={19}/></button>}
      </div>

      <button onClick={() => go('search')} className="mb-6 flex w-full items-center gap-3 rounded-xl border border-[#393735] bg-[#242321] px-3 py-2.5 text-sm text-[#b9b3ac] transition hover:border-[#55514d] hover:bg-[#2b2927]">
        <Search size={16}/><span className="flex-1 text-left">Search movies</span><span className="text-[10px] text-[#77716b]">⌘ K</span>
      </button>

      <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-[#716c66]">Discover</p>
      <nav className="space-y-1">
        {links.map(({id,label,icon:Icon,count}) => {
          const active = activePage === id || (id === 'home' && activePage === 'movie');
          return <button key={id} onClick={() => go(id)} className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-all duration-200 ${active ? 'bg-[#34312e] text-[#f5eee7] shadow-inner' : 'text-[#aaa39b] hover:bg-[#242321] hover:text-white'}`}>
            <Icon size={17} className={active ? 'text-[#f18a5e]' : 'text-[#817b74]'}/>
            <span className="flex-1 text-left">{label}</span>
            {count ? <span className="rounded-md bg-[#3b3733] px-1.5 py-0.5 text-[10px] text-[#d5cec5]">{count}</span> : null}
            {active && <span className="h-1.5 w-1.5 rounded-full bg-[#ed8050]"/>}
          </button>;
        })}
      </nav>

      <div className="mt-auto space-y-3 pt-6">
        <div className="rounded-xl border border-[#34312e] bg-[#242321] p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-[#ddd6ce]"><span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"/> Cinema is ready</div>
          <p className="text-[11px] leading-relaxed text-[#817b74]">Discover movies, series and live entertainment.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#3a3632] text-[#e9a17f]"><UserIcon size={15}/></div>
          <button onClick={() => go('auth')} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-xs font-medium text-[#e8e2da]">{currentUser?.displayName || (currentUser ? 'Your account' : 'Sign in')}</span>
            <span className="block text-[10px] text-[#817b74]">{currentUser?.email || 'Account & preferences'}</span>
          </button>
          <NotificationCenter onNavigate={(page) => go(page as any)}/>
        </div>
        <div className="px-1"><PWAInstallButton variant="banner"/></div>
      </div>
    </div>
  );

  return <>
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] border-r border-[#302e2b] bg-[#1d1c1a] md:block">
      {sidebar(false)}
    </aside>
    <header className="fixed inset-x-0 top-0 z-50 flex h-[58px] items-center justify-between border-b border-[#302e2b] bg-[#1d1c1a]/95 px-4 backdrop-blur-xl md:hidden">
      <button onClick={() => setMobileMenuOpen(true)} className="rounded-lg p-2 text-[#c7c0b8] hover:bg-[#2b2927]" aria-label="Open menu"><Menu size={21}/></button>
      <button onClick={() => go('home')} className="flex items-center gap-2 text-sm font-semibold text-[#f3f0eb]"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#e86b3b] font-black text-white">B</span>BMW CINEMA</button>
      <button onClick={() => onOpenSearch ? onOpenSearch() : go('search')} className="rounded-lg p-2 text-[#c7c0b8]" aria-label="Search"><Search size={19}/></button>
    </header>
    {mobileMenuOpen && <div className="fixed inset-0 z-[60] md:hidden">
      <button className="absolute inset-0 bg-black/65" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation"/>
      <aside className="relative h-full w-[min(84vw,300px)] border-r border-[#34312e] bg-[#1d1c1a] shadow-2xl animate-fadeIn">{sidebar(true)}</aside>
    </div>}
  </>;
};
