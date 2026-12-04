import React, { useMemo } from 'react';
import { Award, Cpu, Crown, Flame, Globe, Shield, Trophy, Zap } from 'lucide-react';
import { ACHIEVEMENTS, getCountryByCode } from '../constants/gameData';
import { UserProfile } from '../types/game';

interface RatingsViewProps {
  users: UserProfile[];
  currentUser: UserProfile | null;
}

function renderAchievementIcon(icon: string, unlocked: boolean) {
  const cls = `w-5 h-5 ${unlocked ? 'text-amber-500' : 'text-slate-400'}`;
  switch (icon) {
    case 'trophy':
      return <Trophy className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'cpu':
      return <Cpu className={cls} />;
    case 'globe':
      return <Globe className={cls} />;
    case 'award':
      return <Award className={cls} />;
    default:
      return <Shield className={cls} />;
  }
}

export const RatingsView: React.FC<RatingsViewProps> = ({ users, currentUser }) => {
  const rankedUsers = useMemo(
    () => [...users].filter((u) => !u.banned).sort((a, b) => b.elo - a.elo),
    [users]
  );

  return (
    <div className="space-y-8">
      {/* Leaderboard Section */}
      <section className="rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
              Reyting jadvali (ELO)
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Shashka Arena bo&apos;yicha eng kuchli o&apos;yinchilar reytingi
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {rankedUsers.length} ta faol o&apos;yinchi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/40">
                <th className="py-3 px-6">O&apos;rin</th>
                <th className="py-3 px-4">O&apos;yinchi</th>
                <th className="py-3 px-4">Davlat</th>
                <th className="py-3 px-4 text-right">O&apos;yinlar</th>
                <th className="py-3 px-4 text-right">G&apos;alabalar</th>
                <th className="py-3 px-4 text-right">Seriya</th>
                <th className="py-3 px-6 text-right">ELO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {rankedUsers.map((player, index) => {
                const country = getCountryByCode(player.countryCode);
                const isMe = currentUser?.id === player.id;
                const winRate =
                  player.totalGames > 0
                    ? Math.round((player.wins / player.totalGames) * 100)
                    : 0;

                return (
                  <tr
                    key={player.id}
                    className={
                      isMe
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-3.5 px-6 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                      #{index + 1}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {player.nickname}
                      {isMe && (
                        <span className="ml-2 text-xs font-normal text-emerald-600 dark:text-emerald-400">
                          (Siz)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                      <span className="mr-1.5" aria-hidden="true">
                        {country.flag}
                      </span>
                      <span>{country.nameUz}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {player.totalGames}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {player.wins} ({winRate}%)
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {player.bestStreak}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {player.elo}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Achievements ("Yutuqlar") Section */}
      <section className="rounded-xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-slate-100">
              Yutuqlar
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {currentUser
                ? `${currentUser.nickname} tomonidan ochilgan yutuqlar: ${currentUser.unlockedAchievements.length}/${ACHIEVEMENTS.length}`
                : "Yutuqlarni ochish va saqlash uchun hisobingizga kiring."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = currentUser?.unlockedAchievements.includes(ach.id) ?? false;
            return (
              <div
                key={ach.id}
                className={`p-4 rounded-xl border transition-colors ${
                  unlocked
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/25'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5">
                  {renderAchievementIcon(ach.icon, unlocked)}
                  <span
                    className={`text-xs font-medium ${
                      unlocked
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {unlocked ? 'Ochilgan' : 'Qulfda'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {ach.titleUz}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {ach.descriptionUz}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
