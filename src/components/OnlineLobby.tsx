import React, { useState } from 'react';
import { Clock, Plus, Trash2, Users } from 'lucide-react';
import { getCountryByCode } from '../constants/gameData';
import { gameStore } from '../services/gameStore';
import { GameCategory, OnlineRoom, UserProfile } from '../types/game';

interface OnlineLobbyProps {
  currentUser: UserProfile | null;
  categories: GameCategory[];
  rooms: OnlineRoom[];
  onEnterRoom: (room: OnlineRoom) => void;
  onOpenAuth: () => void;
}

export const OnlineLobby: React.FC<OnlineLobbyProps> = ({
  currentUser,
  categories,
  rooms,
  onEnterRoom,
  onOpenAuth,
}) => {
  const activeCategories = categories.filter((c) => c.active);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    activeCategories[0]?.id || 'classic'
  );
  const [joinCode, setJoinCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateRoom = () => {
    setErrorMsg(null);
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const category =
      activeCategories.find((c) => c.id === selectedCategoryId) || activeCategories[0];
    if (!category) return;
    const room = gameStore.createRoom(currentUser, category);
    onEnterRoom(room);
  };

  const handleJoinRoom = (roomId: string) => {
    setErrorMsg(null);
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const joined = gameStore.joinRoom(roomId, currentUser);
    if (!joined) {
      setErrorMsg("Bu xonaga qo'shilib bo'lmadi (allaqachon band).");
      return;
    }
    onEnterRoom(joined);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const clean = joinCode.trim().toUpperCase();
    const target = rooms.find((r) => r.code.toUpperCase() === clean);
    if (!target) {
      setErrorMsg("Bunday kodli xona topilmadi.");
      return;
    }
    handleJoinRoom(target.id);
  };

  return (
    <div className="space-y-6">
      {/* Lobby Top Action Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
              Onlayn o&apos;yin xonalari
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Turnir turini tanlab yangi xona oching yoki mavjud raqibga qo&apos;shiling. Ikki brauzer oynasi orqali jonli sinxron o&apos;ynash ham qo&apos;llab-quvvatlanadi.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Kategoriya va vaqt
              </label>
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
              >
                {activeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nameUz} · {Math.round(cat.timeLimitSeconds / 60)} daqiqa ({cat.eloMultiplier}x ELO)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleCreateRoom}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Xona yaratish</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
              Kod orqali qo&apos;shilish
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Do&apos;stingiz yuborgan xona kodini kiriting (masalan: UZ-2026).
            </p>
          </div>

          <form onSubmit={handleJoinByCode} className="mt-4 flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Xona kodi (SH-1234)"
              className="flex-1 px-3 py-2.5 text-sm font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Kirish
            </button>
          </form>

          {errorMsg && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}
        </div>
      </div>

      {/* Active Rooms List */}
      <div className="rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-slate-100">
              Ochiq va faol xonalar
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rooms.length} ta xona
          </span>
        </div>

        {rooms.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Hozircha ochiq xonalar yo&apos;q. Birinchi bo&apos;lib yangi xona yarating!
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {rooms.map((room) => {
              const hostCountry = getCountryByCode(room.hostCountry);
              const isHost = currentUser?.id === room.hostId;
              const isParticipant = isHost || currentUser?.id === room.guestId;

              return (
                <div
                  key={room.id}
                  className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl leading-none shrink-0" aria-hidden="true">
                      {hostCountry.flag}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {room.hostName}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {room.hostElo} ELO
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
                        <span className="font-mono">{room.code}</span>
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
                            ? 'Kutilmoqda'
                            : room.status === 'playing'
                            ? "O'ynalmoqda"
                            : 'Yakunlangan'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => gameStore.removeRoom(room.id)}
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
