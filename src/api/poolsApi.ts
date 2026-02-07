import { supabase } from "./supabaseClient";

export type PoolRow = {
  id: string;
  start_date: string;
  end_date: string;
  created_by: string | null;
  created_at: string;
  status: "open" | "candidate" | "closed";
  candidate_date: string | null;
  candidate_set_at: string | null;
};

export type VoteRow = {
  pool_id: string;
  user_id: string;
  date: string;
  available: boolean;
  updated_at: string;
};

export type DetailsRow = {
  pool_id: string;
  user_id: string;
  arrival_time: string;
  games_text: string | null;
  pizza_text: string | null;
  host: boolean;
  updated_at: string;
};

export type PoolMetaRow = {
  pool_id: string;
  rider_user_id: string | null;
  rider_updated_at: string | null;
};

export type PoolDateRow = {
  pool_id: string;
  date: string;
  created_by: string | null;
  created_at: string;
};

export type UserRow = {
  id: string;
  username: string;
};

function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}

export async function listFuturePools() {
  const { data, error } = await supabase
    .from("pools")
    .select(
      "id, start_date, end_date, created_by, created_at, status, candidate_date, candidate_set_at"
    )
    .gte("end_date", todayISODate())
    .neq("status", "closed")
    .order("start_date", { ascending: true });

  if (error) throw error;
  return (data ?? []) as PoolRow[];
}

export async function createPool(
  start_date: string,
  end_date: string,
  created_by: string
) {
  const { data, error } = await supabase
    .from("pools")
    .insert({ start_date, end_date, created_by })
    .select(
      "id, start_date, end_date, created_by, created_at, status, candidate_date, candidate_set_at"
    )
    .single();

  if (error) throw error;
  return data as PoolRow;
}

export async function getPool(poolId: string) {
  const [
    { data: pool, error: poolError },
    { data: votes, error: votesError },
    { data: details, error: detailsError },
    { data: poolMeta, error: poolMetaError },
    { data: poolDates, error: poolDatesError },
  ] = await Promise.all([
    supabase
      .from("pools")
      .select(
        "id, start_date, end_date, created_by, created_at, status, candidate_date, candidate_set_at"
      )
      .eq("id", poolId)
      .single(),
    supabase
      .from("votes")
      .select("pool_id, user_id, date, available, updated_at")
      .eq("pool_id", poolId),
    supabase
      .from("details")
      .select("pool_id, user_id, arrival_time, games_text, pizza_text, host, updated_at")
      .eq("pool_id", poolId),
    supabase
      .from("pool_meta")
      .select("pool_id, rider_user_id, rider_updated_at")
      .eq("pool_id", poolId)
      .maybeSingle(),
    supabase
      .from("pool_dates")
      .select("pool_id, date, created_by, created_at")
      .eq("pool_id", poolId)
      .order("date", { ascending: true }),
  ]);

  if (poolError) throw poolError;
  if (votesError) throw votesError;
  if (detailsError) throw detailsError;
  if (poolMetaError) throw poolMetaError;
  if (poolDatesError) throw poolDatesError;

  const userIds = new Set<string>();
  votes?.forEach((vote) => userIds.add(String(vote.user_id)));
  details?.forEach((detail) => userIds.add(String(detail.user_id)));
  if (pool?.created_by) userIds.add(String(pool.created_by));

  const users: UserRow[] = [];
  if (userIds.size > 0) {
    const { data: usersData, error: usersError } = await supabase
      .from("app_users")
      .select("id, username")
      .in("id", Array.from(userIds));
    if (usersError) throw usersError;
    users.push(...(usersData ?? []));
  }

  return {
    pool: pool as PoolRow,
    votes: (votes ?? []) as VoteRow[],
    details: (details ?? []) as DetailsRow[],
    pool_meta: (poolMeta ?? null) as PoolMetaRow | null,
    pool_dates: (poolDates ?? []) as PoolDateRow[],
    users,
  };
}

export async function createPoolWithDates(dates: string[], created_by: string) {
  if (dates.length === 0) {
    throw new Error("Inserisci almeno una data.");
  }
  const sorted = [...new Set(dates)].sort();
  const start_date = sorted[0];
  const end_date = sorted[sorted.length - 1];

  const pool = await createPool(start_date, end_date, created_by);

  const payload = sorted.map((date) => ({
    pool_id: pool.id,
    date,
    created_by,
  }));

  const { error } = await supabase
    .from("pool_dates")
    .insert(payload, { defaultToNull: true });
  if (error) throw error;

  return pool;
}

export async function addPoolDates(poolId: string, dates: string[], created_by: string) {
  if (dates.length === 0) return [];
  const payload = Array.from(new Set(dates)).map((date) => ({
    pool_id: poolId,
    date,
    created_by,
  }));

  const { data, error } = await supabase
    .from("pool_dates")
    .upsert(payload, { onConflict: "pool_id,date" })
    .select("pool_id, date, created_by, created_at");
  if (error) throw error;

  const allDates = await supabase
    .from("pool_dates")
    .select("date")
    .eq("pool_id", poolId)
    .order("date", { ascending: true });
  if (allDates.error) throw allDates.error;
  const dateList = (allDates.data ?? []).map((row) => row.date);
  if (dateList.length > 0) {
    const start_date = dateList[0];
    const end_date = dateList[dateList.length - 1];
    await supabase
      .from("pools")
      .update({ start_date, end_date })
      .eq("id", poolId);
  }

  return (data ?? []) as PoolDateRow[];
}

export async function saveVotes(
  poolId: string,
  userId: string,
  availabilityByDate: Record<string, boolean>
) {
  const payload = Object.entries(availabilityByDate).map(([date, available]) => ({
    pool_id: poolId,
    user_id: userId,
    date,
    available,
  }));

  if (payload.length === 0) return [] as VoteRow[];

  const { data, error } = await supabase
    .from("votes")
    .upsert(payload, { onConflict: "pool_id,user_id,date" })
    .select("pool_id, user_id, date, available, updated_at");

  if (error) throw error;
  return (data ?? []) as VoteRow[];
}

export async function saveDetails(
  poolId: string,
  userId: string,
  arrival_time: string,
  games_text: string | null,
  pizza_text: string | null,
  host: boolean
) {
  const { data, error } = await supabase
    .from("details")
    .upsert(
      {
        pool_id: poolId,
        user_id: userId,
        arrival_time,
        games_text,
        pizza_text,
        host,
      },
      { onConflict: "pool_id,user_id" }
    )
    .select("pool_id, user_id, arrival_time, games_text, pizza_text, host, updated_at")
    .single();

  if (error) throw error;

  if (pizza_text && pizza_text.trim().length > 0) {
    const { error: metaError } = await supabase
      .from("pool_meta")
      .upsert(
        {
          pool_id: poolId,
          rider_user_id: userId,
          rider_updated_at: new Date().toISOString(),
        },
        { onConflict: "pool_id" }
      );

    if (metaError) throw metaError;
  }

  return data as DetailsRow;
}

export async function closePool(poolId: string) {
  const { data, error } = await supabase
    .from("pools")
    .update({ status: "closed" })
    .eq("id", poolId)
    .select(
      "id, start_date, end_date, created_by, created_at, status, candidate_date, candidate_set_at"
    )
    .single();

  if (error) throw error;
  return data as PoolRow;
}

export async function setCandidate(poolId: string, candidate_date: string) {
  const { data: existing, error: existingError } = await supabase
    .from("pools")
    .select("candidate_set_at")
    .eq("id", poolId)
    .single();
  if (existingError) throw existingError;

  const candidate_set_at = existing?.candidate_set_at ?? new Date().toISOString();

  const { data, error } = await supabase
    .from("pools")
    .update({ status: "candidate", candidate_date, candidate_set_at })
    .eq("id", poolId)
    .select(
      "id, start_date, end_date, created_by, created_at, status, candidate_date, candidate_set_at"
    )
    .single();

  if (error) throw error;
  return data as PoolRow;
}

export async function getStatsData() {
  const { data: pools, error: poolsError } = await supabase
    .from("pools")
    .select("id, status, candidate_set_at")
    .in("status", ["candidate", "closed"]);

  if (poolsError) throw poolsError;

  const poolIds = (pools ?? []).map((pool) => pool.id);
  if (poolIds.length === 0) {
    return {
      pools: [],
      details: [] as DetailsRow[],
      pool_meta: [] as PoolMetaRow[],
    };
  }

  const [{ data: details, error: detailsError }, { data: poolMeta, error: poolMetaError }] =
    await Promise.all([
      supabase
        .from("details")
        .select("pool_id, user_id, arrival_time, pizza_text, updated_at")
        .in("pool_id", poolIds),
      supabase
        .from("pool_meta")
        .select("pool_id, rider_user_id, rider_updated_at")
        .in("pool_id", poolIds),
    ]);

  if (detailsError) throw detailsError;
  if (poolMetaError) throw poolMetaError;

  return {
    pools: pools ?? [],
    details: (details ?? []) as DetailsRow[],
    pool_meta: (poolMeta ?? []) as PoolMetaRow[],
  };
}
