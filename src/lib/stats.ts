import { differenceInMinutes, parseISO } from "date-fns";

type PoolRow = {
  id: string;
  status: "open" | "candidate" | "closed";
  candidate_set_at: string | null;
};

type DetailsRow = {
  pool_id: string;
  user_id: string;
  arrival_time: string;
  pizza_text: string | null;
  updated_at: string;
};

type PoolMetaRow = {
  pool_id: string;
  rider_user_id: string | null;
};

export function computeAttendanceStats(pools: PoolRow[], details: DetailsRow[]) {
  const eligiblePools = new Set(
    pools.filter((pool) => pool.status === "candidate" || pool.status === "closed").map((pool) => pool.id)
  );

  const counts = new Map<string, number>();
  details.forEach((detail) => {
    if (!eligiblePools.has(detail.pool_id)) return;
    if (!detail.arrival_time || !detail.arrival_time.trim()) return;
    counts.set(detail.user_id, (counts.get(detail.user_id) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([userId, count]) => ({ userId, count }))
    .sort((a, b) => b.count - a.count);
}

export function computeRiderStats(poolMeta: PoolMetaRow[]) {
  const counts = new Map<string, number>();
  poolMeta.forEach((meta) => {
    if (!meta.rider_user_id) return;
    counts.set(meta.rider_user_id, (counts.get(meta.rider_user_id) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([userId, count]) => ({ userId, count }))
    .sort((a, b) => b.count - a.count);
}

export function computePizzaSpeedStats(pools: PoolRow[], details: DetailsRow[]) {
  const candidateMap = new Map(
    pools
      .filter((pool) => pool.status === "candidate" || pool.status === "closed")
      .map((pool) => [pool.id, pool.candidate_set_at])
  );

  const aggregate = new Map<string, { total: number; count: number }>();
  details.forEach((detail) => {
    if (!detail.pizza_text || !detail.pizza_text.trim()) return;
    const candidateSetAt = candidateMap.get(detail.pool_id);
    if (!candidateSetAt) return;
    const diff = differenceInMinutes(parseISO(detail.updated_at), parseISO(candidateSetAt));
    if (diff < 0) return;
    const current = aggregate.get(detail.user_id) ?? { total: 0, count: 0 };
    current.total += diff;
    current.count += 1;
    aggregate.set(detail.user_id, current);
  });

  return Array.from(aggregate.entries())
    .map(([userId, data]) => ({ userId, averageMinutes: data.total / data.count }))
    .sort((a, b) => a.averageMinutes - b.averageMinutes);
}
