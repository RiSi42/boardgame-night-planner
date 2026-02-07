import { differenceInCalendarDays, isAfter, parseISO, subDays } from "date-fns";

export function getPoolDates(startDate: string, endDate: string) {
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  const dates: Date[] = [];
  let cursor = start;
  while (!isAfter(cursor, end)) {
    dates.push(cursor);
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return dates;
}

export function shouldEnterCandidatePhase({
  today,
  startDate,
  activeUsersVotedAll,
}: {
  today: Date;
  startDate: string;
  activeUsersVotedAll: boolean;
}) {
  if (activeUsersVotedAll) return true;
  const threshold = subDays(parseISO(startDate), 7);
  return !isAfter(threshold, today);
}

export function pickCandidateDate(
  dates: Date[],
  votesByDate: Record<string, number>,
  today: Date = new Date()
) {
  if (dates.length === 0) return null;
  let best = dates[0];
  let bestVotes = -1;
  let bestDistance = Number.POSITIVE_INFINITY;

  dates.forEach((date) => {
    const key = date.toISOString().slice(0, 10);
    const votes = votesByDate[key] ?? 0;
    const distance = Math.abs(differenceInCalendarDays(date, today));
    if (votes > bestVotes) {
      best = date;
      bestVotes = votes;
      bestDistance = distance;
      return;
    }
    if (votes === bestVotes) {
      if (distance < bestDistance) {
        best = date;
        bestDistance = distance;
      } else if (distance === bestDistance && date < best) {
        best = date;
      }
    }
  });

  return best;
}

export function computePoolVotingProgress(
  activeUsersCount: number,
  usersWhoVotedCount: number
) {
  if (activeUsersCount <= 0) return 0;
  const percent = Math.round((usersWhoVotedCount / activeUsersCount) * 100);
  return Math.max(0, Math.min(100, percent));
}
