import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import { createPoolWithDates, getPool, getStatsData, listFuturePools } from "../api/poolsApi";
import { listUsers } from "../api/usersApi";
import { useAuth } from "../lib/auth";
import { computeAttendanceStats, computePizzaSpeedStats, computeRiderStats } from "../lib/stats";
import {
  computePoolVotingProgress,
  getPoolDates,
  pickCandidateDate as pickCandidateDateFromLib,
} from "../lib/candidate";
import TopNav from "../components/TopNav";
import Card from "../components/Card";
import Button from "../components/Button";
import Modal from "../components/Modal";
import Badge from "../components/Badge";
import StatWidget from "../components/StatWidget";
import ProgressBar from "../components/ProgressBar";
import toast from "react-hot-toast";

const MAX_OPEN_POOLS = 3;

type DashboardPool = {
  id: string;
  start_date: string;
  end_date: string;
  status: "open" | "candidate" | "closed";
  candidate_date: string | null;
  daysToCandidate: number;
  votePercent: number;
  bestDateAvailableCount: number;
  bestDateLabel: string | null;
};

type LeaderItem = {
  userId: string;
  username: string;
  value: number;
  label?: string;
};

type StatsState = {
  attendance: LeaderItem[];
  rider: LeaderItem[];
  pizzaSpeed: LeaderItem[];
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function clampMin(value: number, min: number) {
  return value < min ? min : value;
}

function formatMinutes(totalMinutes: number) {
  const rounded = Math.round(totalMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  if (hours <= 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

function renderPodium(
  items: LeaderItem[],
  formatValue: (value: number) => string
) {
  if (items.length === 0) {
    return <div className="text-slate-500">Nessun dato</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((index) => {
        const item = items[index];
        return (
          <div
            key={index}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
          >
            <div className="flex items-center justify-between">
              <Badge>{index + 1}°</Badge>
              <span className="text-xs text-slate-500">podio</span>
            </div>
            {item ? (
              <div className="mt-2">
                <div className="font-medium text-slate-900">{item.username}</div>
                <div className="text-xs text-slate-500">{formatValue(item.value)}</div>
              </div>
            ) : (
              <div className="mt-2 text-xs text-slate-400">-</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { session } = useAuth();
  const [pools, setPools] = useState<DashboardPool[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [dateSlots, setDateSlots] = useState<string[]>(Array.from({ length: 6 }, () => ""));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stats, setStats] = useState<StatsState>({ attendance: [], rider: [], pizzaSpeed: [] });

  const openPoolCount = useMemo(
    () => pools.filter((pool) => pool.status !== "closed").length,
    [pools]
  );
  const openPools = useMemo(() => pools.filter((pool) => pool.status === "open"), [pools]);
  const candidatePools = useMemo(
    () => pools.filter((pool) => pool.status === "candidate"),
    [pools]
  );

  const isCreateDisabled = openPoolCount >= MAX_OPEN_POOLS || !session;

  const loadPools = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [futurePools, users, statsData] = await Promise.all([
        listFuturePools(),
        listUsers(),
        getStatsData(),
      ]);
      const activeUsers = users.filter((user) => user.is_active);
      const activeUserIds = new Set(activeUsers.map((user) => user.id));
      const activeCount = activeUsers.length;

      const enriched = await Promise.all(
        futurePools.map(async (pool) => {
          const detail = await getPool(pool.id);
          const voters = new Set<string>();
          detail.votes.forEach((vote) => {
            const id = String(vote.user_id);
            if (activeUserIds.has(id)) {
              voters.add(id);
            }
          });
          const votePercent = computePoolVotingProgress(activeCount, voters.size);

          const start = parseISO(pool.start_date);
          const threshold = subDays(start, 7);
          const daysToCandidate = clampMin(
            differenceInCalendarDays(threshold, new Date()),
            0
          );

          const rawDates = detail.pool_dates.length
            ? detail.pool_dates.map((row) => new Date(row.date))
            : getPoolDates(pool.start_date, pool.end_date);
          const dates = rawDates.filter((date) => !Number.isNaN(date.getTime()));
          const votesByDate: Record<string, number> = {};
          dates.forEach((date) => {
            votesByDate[date.toISOString().slice(0, 10)] = 0;
          });
          detail.votes.forEach((vote) => {
            if (vote.available) {
              votesByDate[vote.date] = (votesByDate[vote.date] ?? 0) + 1;
            }
          });
          const candidate = dates.length
            ? pickCandidateDateFromLib(dates, votesByDate, new Date())
            : null;
          const candidateKey = candidate ? candidate.toISOString().slice(0, 10) : null;
          const bestCount = candidateKey ? votesByDate[candidateKey] ?? 0 : 0;

          return {
            id: pool.id,
            start_date: pool.start_date,
            end_date: pool.end_date,
            status: pool.status,
            candidate_date: pool.candidate_date,
            daysToCandidate,
            votePercent,
            bestDateAvailableCount: bestCount,
            bestDateLabel:
              candidate && !Number.isNaN(candidate.getTime())
                ? format(candidate, "d MMM yyyy")
                : null,
          } as DashboardPool;
        })
      );

      const usersById = new Map(users.map((user) => [user.id, user.username]));
      const attendanceStats = computeAttendanceStats(statsData.pools, statsData.details)
        .slice(0, 3)
        .map((item) => ({
          userId: item.userId,
          username: usersById.get(item.userId) ?? "Utente",
          value: item.count,
        }));

      const riderStats = computeRiderStats(statsData.pool_meta)
        .slice(0, 3)
        .map((item) => ({
          userId: item.userId,
          username: usersById.get(item.userId) ?? "Utente",
          value: item.count,
        }));

      const pizzaStats = computePizzaSpeedStats(statsData.pools, statsData.details)
        .slice(0, 3)
        .map((item) => ({
          userId: item.userId,
          username: usersById.get(item.userId) ?? "Utente",
          value: item.averageMinutes,
        }));

      setStats({ attendance: attendanceStats, rider: riderStats, pizzaSpeed: pizzaStats });
      setPools(enriched);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore caricamento pool";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPools();
  }, []);

  const handleCreatePool = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session) return;
    const selectedDates = dateSlots
      .map((value) => value.trim())
      .filter(Boolean);
    if (selectedDates.length === 0) {
      setError("Inserisci almeno una data.");
      toast.error("Inserisci almeno una data.");
      return;
    }
    if (selectedDates.length > 6) {
      setError("Massimo 6 date.");
      toast.error("Massimo 6 date.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await createPoolWithDates(selectedDates, session.userId);
      setShowModal(false);
      setDateSlots(Array.from({ length: 6 }, () => ""));
      toast.success("Pool creato");
      await loadPools();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore creazione pool";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav />
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Dashboard</h1>
            <p className="mt-2 text-sm text-slate-600">
              Gestisci i prossimi pool per la boardgame night.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setShowModal(true)}
            disabled={isCreateDisabled}
          >
            Crea pool
          </Button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <section className="mt-8 grid gap-4">
          {isLoading && (
            <div className="grid gap-4">
              {[0, 1, 2].map((item) => (
                <Card key={item} className="p-4">
                  <div className="animate-pulse space-y-3">
                    <div className="h-4 w-1/3 rounded bg-slate-100" />
                    <div className="h-3 w-1/2 rounded bg-slate-100" />
                    <div className="h-2 w-full rounded bg-slate-100" />
                  </div>
                </Card>
              ))}
            </div>
          )}
          {!isLoading && pools.length === 0 && (
            <Card className="border-dashed p-6 text-sm text-slate-500">
              Nessun pool futuro. Crea il primo!
            </Card>
          )}
          {openPools.length > 0 && (
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pool aperti
            </div>
          )}
          {openPools.map((pool) => {
            const start = parseISO(pool.start_date);
            const end = parseISO(pool.end_date);
            const sameMonth = format(start, "MMM yyyy") === format(end, "MMM yyyy");
            const rangeLabel = sameMonth
              ? `${format(start, "d")} - ${format(end, "d MMM yyyy")}`
              : `${format(start, "d MMM yyyy")} - ${format(end, "d MMM yyyy")}`;
            return (
              <Link
                to={`/pool/${pool.id}`}
                key={pool.id}
                className="transition"
              >
                <Card
                  className={`p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                    pool.status === "candidate"
                      ? "border-emerald-200 bg-emerald-50 ring-1 ring-emerald-200"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-lg font-semibold">{rangeLabel}</div>
                      <div className="mt-1 text-sm text-slate-600">
                        Giorni a fase candidata: {pool.daysToCandidate}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {pool.bestDateLabel
                          ? `${pool.bestDateAvailableCount} disponibili sulla data migliore (${pool.bestDateLabel})`
                          : "In attesa di voti"}
                      </div>
                    </div>
                    <div className="min-w-[120px] text-right text-sm text-slate-600">
                      <div className="font-medium text-slate-900">{pool.votePercent}%</div>
                      <div>hanno votato</div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={pool.votePercent} />
                  </div>
                </Card>
              </Link>
            );
          })}

          {candidatePools.length > 0 && (
            <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pool candidati
            </div>
          )}
          {candidatePools.map((pool) => {
            const start = parseISO(pool.start_date);
            const end = parseISO(pool.end_date);
            const sameMonth = format(start, "MMM yyyy") === format(end, "MMM yyyy");
            const rangeLabel = sameMonth
              ? `${format(start, "d")} - ${format(end, "d MMM yyyy")}`
              : `${format(start, "d MMM yyyy")} - ${format(end, "d MMM yyyy")}`;
            let candidateLabel = "data";
            if (typeof pool.candidate_date === "string") {
              const parsed = parseISO(pool.candidate_date);
              candidateLabel = Number.isNaN(parsed.getTime())
                ? "data"
                : format(parsed, "d MMM yyyy");
            }
            return (
              <Link
                to={`/pool/${pool.id}`}
                key={pool.id}
                className="transition"
              >
                <Card className="p-4 transition-all hover:-translate-y-0.5 hover:shadow-sm border-emerald-200 bg-emerald-50 ring-1 ring-emerald-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-lg font-semibold">{rangeLabel}</div>
                      <div className="mt-1 text-sm text-slate-600">
                        Data candidata: {candidateLabel}
                      </div>
                    </div>
                    <div className="min-w-[120px] text-right text-sm text-slate-600">
                      <div className="font-medium text-slate-900">{pool.votePercent}%</div>
                      <div>hanno votato</div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <ProgressBar value={pool.votePercent} />
                  </div>
                </Card>
              </Link>
            );
          })}
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Statistiche</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <StatWidget title="Presenze (top 3)">
              {isLoading ? (
                <div className="h-20 animate-pulse rounded bg-slate-100" />
              ) : (
                <>
                  {renderPodium(stats.attendance, (value) => `${value} presenze`)}
                  {stats.attendance[0] && (
                    <div className="mt-3">
                      <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                        🏆 Gran Maestro
                      </Badge>
                    </div>
                  )}
                </>
              )}
            </StatWidget>

            <StatWidget title="Rider (top 3)">
              {isLoading ? (
                <div className="h-20 animate-pulse rounded bg-slate-100" />
              ) : (
                <>
                  {renderPodium(stats.rider, (value) => `${value} volte`)}
                  {stats.rider[0] && (
                    <div className="mt-3">
                      <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                        🍕 Pizza Lord
                      </Badge>
                    </div>
                  )}
                </>
              )}
            </StatWidget>

            <StatWidget title="Pizza speed (top 3)">
              {isLoading ? (
                <div className="h-20 animate-pulse rounded bg-slate-100" />
              ) : (
                <>
                  {renderPodium(stats.pizzaSpeed, (value) => formatMinutes(value))}
                  {stats.pizzaSpeed[0] && (
                    <div className="mt-3">
                      <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                        ⏱ Decision Maker
                      </Badge>
                    </div>
                  )}
                </>
              )}
            </StatWidget>
          </div>
        </section>
      </div>

      <Modal title="Crea nuovo pool" open={showModal} onClose={() => setShowModal(false)}>
        <form className="space-y-4" onSubmit={handleCreatePool}>
          <div className="grid gap-3">
            <div className="text-sm text-slate-600">Inserisci fino a 6 date</div>
            {dateSlots.map((value, index) => (
              <label key={index} className="block text-sm">
                Slot {index + 1}
                <input
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  type="date"
                  value={value}
                  onChange={(event) =>
                    setDateSlots((prev) => {
                      const next = [...prev];
                      next[index] = event.target.value;
                      return next;
                    })
                  }
                  min={todayISO()}
                />
              </label>
            ))}
          </div>

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? "Creazione..." : "Crea"}
          </Button>
        </form>
      </Modal>
    </main>
  );
}
