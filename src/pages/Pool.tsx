import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { addPoolDates, closePool, getPool, saveDetails, saveVotes, setCandidate } from "../api/poolsApi";
import { useAuth } from "../lib/auth";
import TopNav from "../components/TopNav";
import Card from "../components/Card";
import Button from "../components/Button";
import Badge from "../components/Badge";
import Modal from "../components/Modal";
import toast from "react-hot-toast";
import { getPoolDates } from "../lib/candidate";

type PoolData = Awaited<ReturnType<typeof getPool>>;

type DetailsForm = {
  arrival_time: string;
  games_text: string;
  pizza_text: string;
  host: boolean;
};

export default function Pool() {
  const { id } = useParams();
  const { session } = useAuth();
  const [poolData, setPoolData] = useState<PoolData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [availabilityByDate, setAvailabilityByDate] = useState<Record<string, boolean>>({});
  const [votesStatus, setVotesStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [votesDirty, setVotesDirty] = useState(false);
  const [detailsForm, setDetailsForm] = useState<DetailsForm>({
    arrival_time: "",
    games_text: "",
    pizza_text: "",
    host: false,
  });
  const [detailsStatus, setDetailsStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [detailsDirty, setDetailsDirty] = useState(false);
  const initializedVotes = useRef(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autosaveDetailsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const votesSaveId = useRef(0);
  const detailsSaveId = useRef(0);
  const [dateSlots, setDateSlots] = useState<string[]>([]);
  const [isAddingDates, setIsAddingDates] = useState(false);
  const [isSettingCandidate, setIsSettingCandidate] = useState<string | null>(null);

  const pool = poolData?.pool;

  const dateRange = useMemo(() => {
    if (!pool) return [] as string[];
    if (poolData?.pool_dates?.length) {
      return poolData.pool_dates.map((row) => row.date);
    }
    return getPoolDates(pool.start_date, pool.end_date).map((date) =>
      date.toISOString().slice(0, 10)
    );
  }, [pool, poolData]);

  const voteCounts = useMemo(() => {
    const counts = new Map<string, number>();
    dateRange.forEach((date) => counts.set(date, 0));
    poolData?.votes.forEach((vote) => {
      if (vote.available && counts.has(vote.date)) {
        counts.set(vote.date, (counts.get(vote.date) ?? 0) + 1);
      }
    });
    return counts;
  }, [dateRange, poolData]);

  const candidateParticipants = useMemo(() => {
    if (!pool || pool.status !== "candidate" || !pool.candidate_date || !poolData) {
      return [] as { userId: string; username: string }[];
    }
    const candidateDate = pool.candidate_date;
    const voters = new Set<string>();
    poolData.votes.forEach((vote) => {
      if (vote.date === candidateDate && vote.available) {
        voters.add(String(vote.user_id));
      }
    });
    return poolData.users
      .filter((user) => voters.has(String(user.id)))
      .map((user) => ({ userId: String(user.id), username: user.username }));
  }, [pool, poolData]);

  const riderUserId = poolData?.pool_meta?.rider_user_id ?? null;

  const loadPool = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const data = await getPool(id);
      setPoolData(data);
      if (data.pool && session) {
        const initialAvailability: Record<string, boolean> = {};
        const dates = (data.pool_dates?.length
          ? data.pool_dates.map((row) => row.date)
          : getPoolDates(data.pool.start_date, data.pool.end_date).map((date) =>
              date.toISOString().slice(0, 10)
            ));
        dates.forEach((date) => {
          initialAvailability[date] = false;
        });
        data.votes
          .filter((vote) => String(vote.user_id) === session.userId)
          .forEach((vote) => {
            initialAvailability[vote.date] = vote.available;
          });
        setAvailabilityByDate(initialAvailability);
        initializedVotes.current = true;

        const myDetails = data.details.find((detail) => String(detail.user_id) === session.userId);
        setDetailsForm({
          arrival_time: myDetails?.arrival_time ?? "",
          games_text: myDetails?.games_text ?? "",
          pizza_text: myDetails?.pizza_text ?? "",
          host: myDetails?.host ?? false,
        });
        const remainingSlots = Math.max(0, 6 - (data.pool_dates?.length ?? 0));
        setDateSlots(Array.from({ length: remainingSlots }, () => ""));
        setVotesDirty(false);
        setDetailsDirty(false);
        setVotesStatus("saved");
        setDetailsStatus("saved");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore caricamento pool";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPool();
  }, [id]);

  useEffect(() => {
    if (!pool || pool.status !== "open") return;
    if (!session) return;
    if (!initializedVotes.current) return;

    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
    }

    autosaveTimer.current = setTimeout(async () => {
      const currentId = ++votesSaveId.current;
      setVotesStatus("saving");
      try {
        const saved = await saveVotes(pool.id, session.userId, availabilityByDate);
        if (currentId !== votesSaveId.current) return;
        setPoolData((prev) =>
          prev
            ? {
                ...prev,
                votes: [
                  ...prev.votes.filter((vote) => String(vote.user_id) !== session.userId),
                  ...saved,
                ],
              }
            : prev
        );
        setVotesStatus("saved");
        setVotesDirty(false);
      } catch (err) {
        if (currentId !== votesSaveId.current) return;
        const message = err instanceof Error ? err.message : "Errore salvataggio voti";
        setVotesStatus("error");
        toast.error(message);
      } finally {
      }
    }, 800);

    return () => {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
      }
    };
  }, [availabilityByDate, pool, session]);

  const handleManualSave = async () => {
    if (!pool || !session) return;
    const currentId = ++votesSaveId.current;
    setVotesStatus("saving");
    try {
      const saved = await saveVotes(pool.id, session.userId, availabilityByDate);
      if (currentId !== votesSaveId.current) return;
      setPoolData((prev) =>
        prev
          ? {
              ...prev,
              votes: [
                ...prev.votes.filter((vote) => String(vote.user_id) !== session.userId),
                ...saved,
              ],
            }
          : prev
      );
      setVotesStatus("saved");
      setVotesDirty(false);
      toast.success("Voti salvati");
    } catch (err) {
      if (currentId !== votesSaveId.current) return;
      const message = err instanceof Error ? err.message : "Errore salvataggio voti";
      setVotesStatus("error");
      toast.error(message);
    } finally {
    }
  };

  const handleSaveDetails = async () => {
    if (!pool || !session) return;
    if (!detailsForm.arrival_time.trim()) {
      toast.error("Arrival time obbligatorio.");
      return;
    }

    const currentId = ++detailsSaveId.current;
    setDetailsStatus("saving");
    try {
      await saveDetails(
        pool.id,
        session.userId,
        detailsForm.arrival_time,
        detailsForm.games_text || null,
        detailsForm.pizza_text || null,
        detailsForm.host
      );
      if (currentId !== detailsSaveId.current) return;
      setDetailsStatus("saved");
      setDetailsDirty(false);
      toast.success("Dettagli salvati");
      await loadPool();
    } catch (err) {
      if (currentId !== detailsSaveId.current) return;
      const message = err instanceof Error ? err.message : "Errore salvataggio dettagli";
      setDetailsStatus("error");
      toast.error(message);
    } finally {
    }
  };

  useEffect(() => {
    if (!pool || pool.status !== "candidate") return;
    if (!session) return;
    if (!detailsDirty) return;

    if (autosaveDetailsTimer.current) {
      clearTimeout(autosaveDetailsTimer.current);
    }

    autosaveDetailsTimer.current = setTimeout(() => {
      handleSaveDetails();
    }, 800);

    return () => {
      if (autosaveDetailsTimer.current) {
        clearTimeout(autosaveDetailsTimer.current);
      }
    };
  }, [detailsForm, detailsDirty, pool, session]);

  useEffect(() => {
    const shouldWarn = votesDirty || detailsDirty || votesStatus === "saving" || detailsStatus === "saving";
    if (!shouldWarn) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [votesDirty, detailsDirty, votesStatus, detailsStatus]);

  if (isLoading) {
    return (
      <main className="min-h-screen bg-slate-50 text-slate-700">
        <TopNav />
        <div className="mx-auto w-full max-w-5xl px-6 py-10">
          <Card className="p-6">
            <div className="animate-pulse space-y-3">
              <div className="h-4 w-1/3 rounded bg-slate-100" />
              <div className="h-3 w-1/2 rounded bg-slate-100" />
              <div className="h-24 w-full rounded bg-slate-100" />
            </div>
          </Card>
        </div>
      </main>
    );
  }

  if (!pool) {
    return (
      <main className="min-h-screen bg-slate-50 text-slate-700">
        <TopNav />
        <div className="mx-auto w-full max-w-5xl px-6 py-10">Pool non trovato.</div>
      </main>
    );
  }

  const rangeLabel = `${format(parseISO(pool.start_date), "d MMM yyyy")} - ${format(
    parseISO(pool.end_date),
    "d MMM yyyy"
  )}`;

  const canClosePool =
    session && (session.isAdmin || session.userId === String(pool.created_by));

  const handleClosePool = async () => {
    if (!pool) return;
    setIsClosing(true);
    try {
      await closePool(pool.id);
      toast.success("Pool chiuso");
      setShowCloseModal(false);
      await loadPool();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore chiusura pool";
      toast.error(message);
    } finally {
      setIsClosing(false);
    }
  };

  const handleAddDates = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pool || !session) return;
    const selected = dateSlots.map((value) => value.trim()).filter(Boolean);
    if (selected.length === 0) {
      toast.error("Inserisci almeno una data.");
      return;
    }
    setIsAddingDates(true);
    try {
      await addPoolDates(pool.id, selected, session.userId);
      toast.success("Date aggiunte");
      await loadPool();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore aggiunta date";
      toast.error(message);
    } finally {
      setIsAddingDates(false);
    }
  };

  const handleSetCandidate = async (date: string) => {
    if (!pool || !session?.isAdmin) return;
    setIsSettingCandidate(date);
    try {
      await setCandidate(pool.id, date);
      toast.success("Data candidata impostata");
      await loadPool();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore impostazione candidata";
      toast.error(message);
    } finally {
      setIsSettingCandidate(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav />
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Pool</h1>
            <p className="mt-2 text-sm text-slate-600">{rangeLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge>{pool.status}</Badge>
            {canClosePool && pool.status !== "closed" && (
              <Button variant="secondary" onClick={() => setShowCloseModal(true)}>
                Chiudi pool
              </Button>
            )}
          </div>
        </div>

        {pool.status === "closed" && (
          <Card className="mt-6 border-amber-200 bg-amber-50 p-6">
            <div className="text-sm text-amber-800">Pool non disponibile.</div>
          </Card>
        )}

        {pool.status === "open" && (
          <section className="mt-8 grid gap-6">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">Disponibilita</h2>
              <p className="mt-1 text-sm text-slate-600">Seleziona le date in cui sei disponibile.</p>
              <div className="mt-4 grid gap-3">
                {dateRange.map((date) => (
                  <label key={date} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-sm text-slate-700">
                      {format(parseISO(date), "eeee d MMM yyyy")}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(availabilityByDate[date])}
                      onChange={(event) =>
                        setAvailabilityByDate((prev) => ({
                          ...prev,
                          [date]: event.target.checked,
                        }))
                      }
                      onBlur={() => setVotesDirty(true)}
                      onClick={() => setVotesDirty(true)}
                      onInput={() => setVotesDirty(true)}
                    />
                  </label>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button type="button" onClick={handleManualSave} disabled={votesStatus === "saving"}>
                  {votesStatus === "saving" ? "Salvataggio..." : "Salva ora"}
                </Button>
                <span className="text-xs text-slate-500">Autosave attivo</span>
                <span className="text-xs text-slate-500">
                  {votesStatus === "saved" && "Salvato ✓"}
                  {votesStatus === "saving" && "Salvataggio..."}
                  {votesStatus === "error" && "Errore, riprova"}
                </span>
              </div>
            </Card>

            {session?.isAdmin && (
              <Card className="p-6">
                <h2 className="text-lg font-semibold">Seleziona data candidata</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Solo admin: scegli una data e rendila candidata.
                </p>
                <div className="mt-4 grid gap-2 text-sm">
                  {dateRange.map((date) => (
                    <div key={date} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                      <span>{format(parseISO(date), "eee d MMM yyyy")}</span>
                      <Button
                        variant="secondary"
                        type="button"
                        onClick={() => handleSetCandidate(date)}
                        disabled={isSettingCandidate === date}
                      >
                        {isSettingCandidate === date ? "Imposto..." : "Rendi candidata"}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {dateSlots.length > 0 && (
              <Card className="p-6">
                <h2 className="text-lg font-semibold">Aggiungi date</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Puoi solo aggiungere nuove date finche ci sono slot liberi.
                </p>
                <form className="mt-4 space-y-3" onSubmit={handleAddDates}>
                  {dateSlots.map((value, index) => (
                    <label key={index} className="block text-sm">
                      Slot {index + 1}
                      <input
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        type="date"
                        value={value}
                        onChange={(event) =>
                          setDateSlots((prev) => {
                            const next = [...prev];
                            next[index] = event.target.value;
                            return next;
                          })
                        }
                      />
                    </label>
                  ))}
                  <Button type="submit" disabled={isAddingDates}>
                    {isAddingDates ? "Aggiunta..." : "Aggiungi date"}
                  </Button>
                </form>
              </Card>
            )}

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Riepilogo voti</h2>
              <div className="mt-4 grid gap-2 text-sm text-slate-600">
                {dateRange.map((date) => (
                  <div key={date} className="flex items-center justify-between">
                    <span>{format(parseISO(date), "eee d MMM")}</span>
                    <span className="font-medium text-slate-900">{voteCounts.get(date) ?? 0}</span>
                  </div>
                ))}
              </div>
            </Card>
          </section>
        )}

        {pool.status === "candidate" && (
          <section className="mt-8 grid gap-6">
            <Card className="border-emerald-200 bg-emerald-50 p-6">
              <h2 className="text-lg font-semibold text-emerald-900">Data candidata</h2>
              <p className="mt-2 text-sm text-emerald-800">
                {pool.candidate_date
                  ? format(parseISO(pool.candidate_date), "eeee d MMM yyyy")
                  : "Non disponibile"}
              </p>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Partecipanti</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2">Username</th>
                      <th className="py-2">Arrival time</th>
                      <th className="py-2">Games</th>
                      <th className="py-2">Pizza</th>
                      <th className="py-2 text-center">Host</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidateParticipants.map((participant) => {
                      const detail = poolData?.details.find(
                        (row) => String(row.user_id) === participant.userId
                      );
                      const isSelf = session?.userId === participant.userId;
                      const isRider = riderUserId === participant.userId;
                      const usernameLabel = participant.username;
                      return (
                        <tr
                          key={participant.userId}
                          className={`border-b border-slate-100 ${isRider ? "bg-amber-50/60" : ""}`}
                        >
                          <td className="py-2 font-medium text-slate-900">
                            <div className="flex items-center gap-2">
                              <span>{usernameLabel}</span>
                              {isRider && (
                                <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                                  rider
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-2">
                            {isSelf ? (
                              <input
                                className="w-full rounded-lg border border-slate-200 px-2 py-1"
                                value={detailsForm.arrival_time}
                                onChange={(event) =>
                                  setDetailsForm((prev) => ({
                                    ...prev,
                                    arrival_time: event.target.value,
                                  }))
                                }
                                onBlur={() => setDetailsDirty(true)}
                                onInput={() => setDetailsDirty(true)}
                                placeholder="Es. 19:30"
                              />
                            ) : (
                              <span className="text-slate-700">{detail?.arrival_time ?? "-"}</span>
                            )}
                          </td>
                          <td className="py-2">
                            {isSelf ? (
                              <input
                                className="w-full rounded-lg border border-slate-200 px-2 py-1"
                                value={detailsForm.games_text}
                                onChange={(event) =>
                                  setDetailsForm((prev) => ({
                                    ...prev,
                                    games_text: event.target.value,
                                  }))
                                }
                                onBlur={() => setDetailsDirty(true)}
                                onInput={() => setDetailsDirty(true)}
                                placeholder="Preferenze"
                              />
                            ) : (
                              <span className="text-slate-700">{detail?.games_text ?? "-"}</span>
                            )}
                          </td>
                          <td className="py-2">
                            {isSelf ? (
                              <input
                                className="w-full rounded-lg border border-slate-200 px-2 py-1"
                                value={detailsForm.pizza_text}
                                onChange={(event) =>
                                  setDetailsForm((prev) => ({
                                    ...prev,
                                    pizza_text: event.target.value,
                                  }))
                                }
                                onBlur={() => setDetailsDirty(true)}
                                onInput={() => setDetailsDirty(true)}
                                placeholder="Ordini pizza"
                              />
                            ) : (
                              <span className="text-slate-700">{detail?.pizza_text ?? "-"}</span>
                            )}
                          </td>
                          <td className="py-2 text-center">
                            {isSelf ? (
                              <input
                                type="checkbox"
                                checked={detailsForm.host}
                                onChange={(event) =>
                                  setDetailsForm((prev) => ({
                                    ...prev,
                                    host: event.target.checked,
                                  }))
                                }
                                onBlur={() => setDetailsDirty(true)}
                                onClick={() => setDetailsDirty(true)}
                              />
                            ) : (
                              <span className="text-slate-700">{detail?.host ? "Si" : "-"}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button type="button" onClick={handleSaveDetails} disabled={detailsStatus === "saving" || !session}>
                  {detailsStatus === "saving" ? "Salvataggio..." : "Salva dettagli"}
                </Button>
                <span className="text-xs text-slate-500">Arrival time obbligatorio.</span>
                <span className="text-xs text-slate-500">
                  {detailsStatus === "saved" && "Salvato ✓"}
                  {detailsStatus === "saving" && "Salvataggio..."}
                  {detailsStatus === "error" && "Errore, riprova"}
                </span>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Riepilogo voti</h2>
              <div className="mt-4 grid gap-2 text-sm text-slate-600">
                {dateRange.map((date) => (
                  <div key={date} className="flex items-center justify-between">
                    <span>{format(parseISO(date), "eee d MMM")}</span>
                    <span className="font-medium text-slate-900">{voteCounts.get(date) ?? 0}</span>
                  </div>
                ))}
              </div>
            </Card>
          </section>
        )}
      </div>

      <Modal
        title="Chiudere il pool?"
        open={showCloseModal}
        onClose={() => setShowCloseModal(false)}
      >
        <p className="text-sm text-slate-600">
          Questa azione imposta lo stato su chiuso. Non potrai riaprirlo.
        </p>
        <div className="mt-4 flex gap-3">
          <Button variant="secondary" onClick={() => setShowCloseModal(false)}>
            Annulla
          </Button>
          <Button onClick={handleClosePool} disabled={isClosing}>
            {isClosing ? "Chiusura..." : "Chiudi pool"}
          </Button>
        </div>
      </Modal>
    </main>
  );
}
