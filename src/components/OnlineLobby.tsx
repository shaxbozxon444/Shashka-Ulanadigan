import React, { useEffect, useState } from 'react';
import { Clock, KeyRound, Plus, Trash2, Users } from 'lucide-react';
import { gameStore } from '../services/gameStore';
import { onlineClient } from '../services/onlineClient';
import { GameCategory, OnlineRoom, UserProfile } from '../types/game';

interface OnlineLobbyProps {
  currentUser: UserProfile | null;
  categories: GameCategory[];
  rooms: OnlineRoom[];
  initialJoinCode?: string;
  serverError: string | null;
  isConnected: boolean;
  onUserReady: (user: UserProfile) => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  currentUser,
  categories,
  rooms,
  initialJoinCode = '',
  serverError,
  isConnected,
  onUserReady,
}) => {
  const activeCategories = categories.filter((c) => c.active);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    activeCategories[0]?.id || 'classic'
  );
  const [playerName, setPlayerName] = useState<string>(currentUser?.nickname || '');
  const [joinCode, setJoinCode] = useState<string>(initialJoinCode);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setPlayerName(currentUser.nickname);
    }
  }, [currentUser]);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode);
    }
  }, [initialJoinCode]);

  const ensurePlayer = (): UserProfile | null => {
    setLocalError(null);
    const res = gameStore.ensureQuickProfile(
      playerName,
      currentUser?.countryCode || 'UZ'
    );
    if (!res.ok || !res.user) {
      setLocalError(res.errorUz || 'Ismingizni kiriting');
      return null;
    }
    onUserReady(res.user);
    return res.user;
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const user = ensurePlayer();
    if (!user) return;
    const category =
      activeCategories.find((c) => c.id === selectedCategoryId) || activeCategories[0];
    if (!category) return;
    onlineClient.createRoom(user, category);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim();
    if (!clean) {
      setLocalError('Xona kodini kiriting.');
      return;
    }
    const user = ensurePlayer();
    if (!user) return;
    onlineClient.joinRoom(clean, user);
  };

  const handleJoinRoom = (roomId: string) => {
    const user = ensurePlayer();
    if (!user) return;
    onlineClient.joinRoom(roomId, user);
  };

  const displayError = localError || serverError;

  return (
    <div className="space-y-6">
      {/* Step 1: Quick Name Input (no password or country required) */}
      <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
              Onlayn o&apos;yin — Tezkor ulanish
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Ismingizni yozing, xona yarating yoki do&apos;stingiz yuborgan 4 xonali kod bilan kiring.
            </p>
          </div>
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
              isConnected
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
            }`}
          >
            {isConnected ? 'Serverga ulangan' : 'Ulanmoqda...'}
          </span>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Ismingiz
          </label>
          <input
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Masalan: Alisher"
            maxLength={20}
            className="w-full sm:max-w-md px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {displayError && (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {displayError}
          </div>
        )}
      </div>

      {/* Step 2: Create Room OR Join with Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <form
          onSubmit={handleCreateRoom}
          className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
        >
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              Yangi xona yaratish
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Xona yaratganingizdan so&apos;ng sizga 4 xonali kod va havola beriladi — do&apos;stingizga yuboring.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                O&apos;yin vaqti
              </label>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nameUz} · {Math.round(cat.timeLimitSeconds / 60)} daqiqa
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Xona yaratish</span>
            </button>
          </div>
        </form>

        <form
          onSubmit={handleJoinByCode}
          className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
        >
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-slate-100">
              Kod orqali ulanish
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Do&apos;stingiz yuborgan 4 xonali xona kodini kiriting va o&apos;yinga qo&apos;shiling.
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Kod (masalan: 4821)"
                maxLength={12}
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              Ulanish
            </button>
          </div>
        </form>
      </div>

      {/* Live Server Rooms List */}
      <div className="rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
              Ochiq xonalar ro&apos;yxati
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rooms.length} ta xona
          </span>
        </div>

        {rooms.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Hozircha ochiq xonalar yo&apos;q. Yuqorida ismingizni yozib &quot;Xona yaratish&quot; tugmasini bosing.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rooms.map((room) => {
              const isHost = currentUser?.id === room.hostId;
              const isParticipant = isHost || currentUser?.id === room.guestId;

              return (
                <div
                  key={room.id}
                  className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {room.hostName.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {room.hostName}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                          Kod: {room.code}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span>{room.categoryNameUz}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" />
                          {Math.round(room.timeLimitSeconds / 60)} daqiqa
                        </span>
                        <span>·</span>
                        <span
                          className={
                            room.status === 'waiting'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : room.status === 'playing'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {room.status === 'waiting'
                            ? 'Raqib kutilmoqda'
                            : room.status === 'playing'
                            ? `${room.guestName || 'Raqib'} bilan o'ynalmoqda`
                            : 'Yakunlangan'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onlineClient.deleteRoom(room.id, currentUser!.id)}
                        aria-label="Xonani o'chirish"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    {room.status === 'waiting' || isParticipant ? (
                      <button
                        type="button"
                        onClick={() => handleJoinRoom(room.id)}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                      >
                        {isParticipant ? 'Xonaga kirish' : "Qo'shilish"}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 px-3 py-2">Band</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
