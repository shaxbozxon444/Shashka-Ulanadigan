import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  FolderKanban,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { isFirebaseConfigured } from '../config/firebaseConfig';
import { COUNTRIES, getCountryByCode } from '../constants/gameData';
import { gameStore } from '../services/gameStore';
import {
  BotDifficulty,
  BotDifficultyConfig,
  GameCategory,
  OnlineRoom,
  UserProfile,
} from '../types/game';

interface AdminPanelProps {
  users: UserProfile[];
  categories: GameCategory[];
  botConfigs: Record<BotDifficulty, BotDifficultyConfig>;
  rooms: OnlineRoom[];
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  users,
  categories,
  botConfigs,
  rooms,
}) => {
  const [isAdminAuthed, setIsAdminAuthed] = useState<boolean>(() =>
    gameStore.isAdminAuthenticated()
  );
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'users' | 'categories' | 'analytics'>('users');
  const [searchQuery, setSearchQuery] = useState('');

  // New/Edit Category Form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catMinutes, setCatMinutes] = useState(5);
  const [catMultiplier, setCatMultiplier] = useState(1.2);

  // Local editable bot configs
  const [draftBotConfigs, setDraftBotConfigs] =
    useState<Record<BotDifficulty, BotDifficultyConfig>>(botConfigs);
  const [botSavedMsg, setBotSavedMsg] = useState(false);

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (gameStore.verifyAdminCredentials(adminUser, adminPass)) {
      setIsAdminAuthed(true);
    } else {
      setLoginError("Login yoki parol noto'g'ri.");
    }
  };

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.nickname.toLowerCase().includes(q) ||
        getCountryByCode(u.countryCode).nameUz.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const analytics = useMemo(() => {
    const activeUsers = users.filter((u) => !u.banned);
    const avgElo =
      activeUsers.length > 0
        ? Math.round(activeUsers.reduce((sum, u) => sum + u.elo, 0) / activeUsers.length)
        : 1200;

    const countryCounts = new Map<string, number>();
    for (const u of users) {
      countryCounts.set(u.countryCode, (countryCounts.get(u.countryCode) || 0) + 1);
    }
    const topCountries = Array.from(countryCounts.entries())
      .map(([code, count]) => ({
        country: COUNTRIES.find((c) => c.code === code) || getCountryByCode(code),
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      totalUsers: users.length,
      bannedUsers: users.filter((u) => u.banned).length,
      matchesToday: gameStore.getMatchesToday(),
      avgElo,
      activeRooms: rooms.filter((r) => r.status !== 'finished').length,
      topCountries,
    };
  }, [users, rooms]);

  if (!isAdminAuthed) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2.5 mb-2">
            <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h1 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
              Admin Boshqaruv Paneli
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Foydalanuvchilar, turnir kategoriyalari va bot sozlamalarini boshqarish uchun administrator kirishi talab etiladi.
          </p>

          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {loginError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Administrator logini
              </label>
              <input
                type="text"
                required
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                placeholder="admin"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Parol
              </label>
              <input
                type="password"
                required
                value={adminPass}
                onChange={(e) => setAdminPass(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
            >
              Panelga kirish
            </button>
          </form>

          <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
            Sinov kirish ma&apos;lumotlari: login <span className="font-mono">admin</span>, parol{' '}
            <span className="font-mono">shashka2026</span>
          </p>
        </div>
      </div>
    );
  }

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const newCat: GameCategory = {
      id: `cat_${Date.now()}`,
      nameUz: catName.trim(),
      descriptionUz: catDesc.trim() || `${catMinutes} daqiqalik o'yin rejimi`,
      timeLimitSeconds: Math.max(60, catMinutes * 60),
      eloMultiplier: Number(catMultiplier) || 1.0,
      active: true,
    };
    gameStore.saveCategories([...categories, newCat]);
    setCatName('');
    setCatDesc('');
  };

  const handleToggleCategory = (id: string) => {
    gameStore.saveCategories(
      categories.map((c) => (c.id === id ? { ...c, active: !c.active } : c))
    );
  };

  const handleDeleteCategory = (id: string) => {
    gameStore.saveCategories(categories.filter((c) => c.id !== id));
  };

  const handleSaveBotConfigs = () => {
    gameStore.saveBotConfigs(draftBotConfigs);
    setBotSavedMsg(true);
    window.setTimeout(() => setBotSavedMsg(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Admin Boshqaruv Paneli
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Foydalanuvchilar, turnir kategoriyalari, bot parametrlari va statistika
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            gameStore.logoutAdmin();
            setIsAdminAuthed(false);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Admin chiqishi</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'users'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Foydalanuvchilar</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'categories'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <FolderKanban className="w-3.5 h-3.5" />
          <span>Kategoriyalar / Turnirlar</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Statistika</span>
        </button>
      </div>

      {/* Tab 1: Users */}
      {activeTab === 'users' && (
        <div className="rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
              Ro&apos;yxatdan o&apos;tgan o&apos;yinchilar ({filteredUsers.length})
            </h2>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nikneym yoki davlat bo'yicha qidirish..."
              className="w-full sm:w-64 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-3 px-6">O&apos;yinchi</th>
                  <th className="py-3 px-4">Davlat</th>
                  <th className="py-3 px-4 text-right">ELO</th>
                  <th className="py-3 px-4 text-right">G&apos;alaba / Jami</th>
                  <th className="py-3 px-4">Holat</th>
                  <th className="py-3 px-6 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const country = getCountryByCode(u.countryCode);
                  return (
                    <tr key={u.id}>
                      <td className="py-3 px-6 font-semibold text-slate-900 dark:text-slate-100">
                        {u.nickname}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {country.flag} {country.nameUz}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {u.elo}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {u.wins} / {u.totalGames}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        {u.banned ? (
                          <span className="text-rose-600 dark:text-rose-400">Bloklangan</span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">Faol</span>
                        )}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => gameStore.toggleBanUser(u.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                              u.banned
                                ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                : 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                            }`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>{u.banned ? 'Ochish' : 'Bloklash'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => gameStore.resetUserStats(u.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Nolga tushirish</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Categories & Bot Parameters */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Categories Management */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100 mb-4">
                Turnir va o&apos;yin kategoriyalari
              </h2>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 mb-6">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {cat.nameUz}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {cat.descriptionUz} · {Math.round(cat.timeLimitSeconds / 60)} daqiqa ·{' '}
                        {cat.eloMultiplier}x ELO
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(cat.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
                          cat.active
                            ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {cat.active ? 'Faol' : 'Nofaol'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        aria-label="O'chirish"
                        className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddCategory}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Yangi kategoriya qo&apos;shish
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Kategoriya nomi (masalan: Super Turnir)"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Qisqacha tavsif"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Vaqt limiti (daqiqa)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={catMinutes}
                      onChange={(e) => setCatMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      ELO koeffitsienti
                    </label>
                    <input
                      type="number"
                      step={0.1}
                      min={0.5}
                      max={3.0}
                      value={catMultiplier}
                      onChange={(e) => setCatMultiplier(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Qo&apos;shish</span>
                </button>
              </form>
            </div>
          </div>

          {/* Bot Parameters */}
          <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
                Bot qiyinlik parametrlari
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Minimax Alpha-Beta qidiruv chuqurligi va fikrlash vaqti
              </p>
            </div>

            {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((lvl) => {
              const cfg = draftBotConfigs[lvl];
              return (
                <div
                  key={lvl}
                  className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {cfg.labelUz}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Chuqurlik (Depth 1–7)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={7}
                        value={cfg.depth}
                        onChange={(e) =>
                          setDraftBotConfigs((prev) => ({
                            ...prev,
                            [lvl]: { ...prev[lvl], depth: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Tasodifiylik (0–0.5)
                      </label>
                      <input
                        type="number"
                        step={0.05}
                        min={0}
                        max={0.5}
                        value={cfg.randomness}
                        onChange={(e) =>
                          setDraftBotConfigs((prev) => ({
                            ...prev,
                            [lvl]: { ...prev[lvl], randomness: Number(e.target.value) },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleSaveBotConfigs}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                Saqlash
              </button>
              {botSavedMsg && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  Parametrlar saqlandi!
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Jami o&apos;yinchilar
              </div>
              <div className="mt-1 text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {analytics.totalUsers}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Bloklangan: {analytics.bannedUsers}
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Bugungi partiyalar
              </div>
              <div className="mt-1 text-2xl font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {analytics.matchesToday}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Oxirgi 24 soat
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                O&apos;rtacha ELO
              </div>
              <div className="mt-1 text-2xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {analytics.avgElo}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Faol reyting
              </div>
            </div>

            <div className="p-5 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Faol onlayn xonalar
              </div>
              <div className="mt-1 text-2xl font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                {analytics.activeRooms}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Kutilayotgan va jonli
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100 mb-4">
                Top davlatlar
              </h2>
              <div className="space-y-3">
                {analytics.topCountries.map(({ country, count }) => {
                  const pct =
                    analytics.totalUsers > 0
                      ? Math.round((count / analytics.totalUsers) * 100)
                      : 0;
                  return (
                    <div key={country.code} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {country.flag} {country.nameUz}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100 mb-2">
                Ma&apos;lumotlar bazasi holati
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Joriy rejim:{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {isFirebaseConfigured()
                    ? 'Firebase Cloud ulangan'
                    : 'Avtonom mahalliy rejim (LocalStorage + BroadcastChannel)'}
                </span>
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Jonli bulutli Firebase Firestore va Authentication yoqish uchun{' '}
                <code className="font-mono text-emerald-700 dark:text-emerald-300">
                  src/config/firebaseConfig.ts
                </code>{' '}
                fayliga Firebase loyiha kalitlarini kiriting yoki <code className="font-mono">.env</code>{' '}
                faylida <code className="font-mono">VITE_FIREBASE_*</code> o&apos;zgaruvchilarini sozlang.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
