import { useEffect, useState } from 'react';
import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { GameArena } from './components/GameArena';
import { OnlineLobby } from './components/OnlineLobby';
import { RatingsView } from './components/RatingsView';
import { gameStore } from './services/gameStore';
import { onlineClient } from './services/onlineClient';
import {
  AppSection,
  BoardStyle,
  BotDifficulty,
  BotDifficultyConfig,
  GameCategory,
  OnlineRoom,
  ThemeMode,
  UserProfile,
} from './types/game';
import { soundFX } from './utils/sound';

export default function App() {
  const [initialRoomCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim();
  });

  const [section, setSection] = useState<AppSection>(() =>
    initialRoomCode ? 'online' : 'play'
  );
  const [arenaMode, setArenaMode] = useState<'bot' | 'online' | 'local'>(() =>
    initialRoomCode ? 'online' : 'bot'
  );
  const [activeRoom, setActiveRoom] = useState<OnlineRoom | null>(null);
  const [onlineRooms, setOnlineRooms] = useState<OnlineRoom[]>([]);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);

  const [theme, setTheme] = useState<ThemeMode>(() => gameStore.getTheme());
  const [boardStyle, setBoardStyle] = useState<BoardStyle>(() => gameStore.getBoardStyle());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    gameStore.getSoundEnabled()
  );

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    gameStore.getCurrentUser()
  );
  const [users, setUsers] = useState<UserProfile[]>(() => gameStore.getUsers());
  const [categories, setCategories] = useState<GameCategory[]>(() =>
    gameStore.getCategories()
  );
  const [botConfigs, setBotConfigs] = useState<
    Record<BotDifficulty, BotDifficultyConfig>
  >(() => gameStore.getBotConfigs());

  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Sync theme on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    gameStore.setTheme(theme);
  }, [theme]);

  // Sync sound
  useEffect(() => {
    soundFX.setEnabled(soundEnabled);
    gameStore.setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  // Subscribe to local user/stats/settings store
  useEffect(() => {
    const refresh = () => {
      setCurrentUser(gameStore.getCurrentUser());
      setUsers(gameStore.getUsers());
      setCategories(gameStore.getCategories());
      setBotConfigs(gameStore.getBotConfigs());
    };
    const unsubscribe = gameStore.subscribe(refresh);
    return unsubscribe;
  }, []);

  // Subscribe to real-time WebSocket multiplayer server
  useEffect(() => {
    const unsubLobby = onlineClient.subscribeLobby((rooms) => {
      setOnlineRooms(rooms);
    });
    const unsubRoom = onlineClient.subscribeRoom((room) => {
      setActiveRoom(room);
      if (room) {
        setOnlineError(null);
        setArenaMode('online');
        setSection('online');
      }
    });
    const unsubErr = onlineClient.subscribeErrors((msg) => {
      setOnlineError(msg);
    });
    const unsubStatus = onlineClient.subscribeStatus((connected) => {
      setWsConnected(connected);
    });

    return () => {
      unsubLobby();
      unsubRoom();
      unsubErr();
      unsubStatus();
    };
  }, []);

  const navigateTo = (target: AppSection) => {
    setOnlineError(null);
    setSection(target);
    if (target === 'bot') {
      onlineClient.leaveRoom();
      setArenaMode('bot');
    } else if (target === 'play') {
      if (!activeRoom && arenaMode === 'online') {
        setArenaMode('bot');
      }
    } else if (target === 'online') {
      setArenaMode('online');
    }
  };

  const handleExitOnlineRoom = () => {
    onlineClient.leaveRoom();
    setActiveRoom(null);
  };

  const navItems: { id: AppSection; label: string }[] = [
    { id: 'play', label: "O'yin" },
    { id: 'bot', label: 'Bot bilan' },
    { id: 'online', label: 'Onlayn' },
    { id: 'ratings', label: 'Reyting' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B111A] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B111A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('play')}
            className="text-lg sm:text-xl font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Shashka Arena
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-emerald-600 text-slate-900 dark:text-slate-100'
                      : 'border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              {currentUser
                ? `${currentUser.nickname} · ${currentUser.elo}`
                : 'Kirish'}
            </button>
          </div>
        </div>

        {/* Mobile Nav Row (compact, single-line scrollable) */}
        <nav className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto text-xs font-medium text-slate-600 dark:text-slate-400">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`pb-1 border-b-2 whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-emerald-600 text-slate-900 dark:text-slate-100'
                    : 'border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Workspace Toolbar (Theme, Board Style, Sound) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Klassik 8×8 rus shashkasi · Urish majburiy · Damka erkin yurishi
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Board style segmented control */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  setBoardStyle('wood');
                  gameStore.setBoardStyle('wood');
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  boardStyle === 'wood'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Yog&apos;och
              </button>
              <button
                type="button"
                onClick={() => {
                  setBoardStyle('glass');
                  gameStore.setBoardStyle('glass');
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  boardStyle === 'glass'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Shisha
              </button>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Tungi</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Kunduzgi</span>
                </>
              )}
            </button>

            {/* Sound toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C2A] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Ovoz yoniq</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                  <span>Ovoz o&apos;chiq</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Active View */}
        {(section === 'play' || section === 'bot') && (
          <GameArena
            mode={arenaMode === 'online' && !activeRoom ? 'bot' : arenaMode}
            currentUser={currentUser}
            boardStyle={boardStyle}
            botConfigs={botConfigs}
            activeRoom={activeRoom}
            onExitOnlineRoom={handleExitOnlineRoom}
            onOpenAuth={() => setAuthModalOpen(true)}
            onModeChange={(nextMode) => {
              if (nextMode === 'online') {
                navigateTo('online');
              } else {
                setArenaMode(nextMode);
              }
            }}
          />
        )}

        {section === 'online' &&
          (activeRoom ? (
            <GameArena
              mode="online"
              currentUser={currentUser}
              boardStyle={boardStyle}
              botConfigs={botConfigs}
              activeRoom={activeRoom}
              onExitOnlineRoom={handleExitOnlineRoom}
              onOpenAuth={() => setAuthModalOpen(true)}
              onModeChange={(nextMode) => {
                if (nextMode !== 'online') {
                  onlineClient.leaveRoom();
                  setActiveRoom(null);
                  setArenaMode(nextMode);
                  setSection('play');
                }
              }}
            />
          ) : (
            <OnlineLobby
              currentUser={currentUser}
              categories={categories}
              rooms={onlineRooms}
              initialJoinCode={initialRoomCode}
              serverError={onlineError}
              isConnected={wsConnected}
              onUserReady={(user) => setCurrentUser(user)}
            />
          ))}

        {section === 'ratings' && (
          <RatingsView users={users} currentUser={currentUser} />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 sm:px-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Shashka Arena · 8×8 Onlayn Shashka Platformasi
      </footer>

      {/* Auth / Profile Modal */}
      <AuthModal
        isOpen={authModalOpen}
        currentUser={currentUser}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(user) => setCurrentUser(user)}
      />
    </div>
  );
}
