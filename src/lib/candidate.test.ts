import { describe, expect, it } from "vitest";
import {
  computePoolVotingProgress,
  getPoolDates,
  pickCandidateDate,
  shouldEnterCandidatePhase,
} from "./candidate";

const iso = (date: Date) => date.toISOString().slice(0, 10);

describe("candidate utils", () => {
  it("getPoolDates returns contiguous 2..5 days", () => {
    const dates = getPoolDates("2026-03-10", "2026-03-12");
    expect(dates.length).toBe(3);
    expect(iso(dates[0])).toBe("2026-03-10");
    expect(iso(dates[2])).toBe("2026-03-12");
  });

  it("shouldEnterCandidatePhase when today >= start-7", () => {
    const today = new Date("2026-03-01T00:00:00Z");
    const startDate = "2026-03-08"; // start-7 = 2026-03-01
    expect(shouldEnterCandidatePhase({ today, startDate, activeUsersVotedAll: false })).toBe(true);
  });

  it("shouldEnterCandidatePhase when all active users voted", () => {
    const today = new Date("2026-02-01T00:00:00Z");
    const startDate = "2026-03-08";
    expect(shouldEnterCandidatePhase({ today, startDate, activeUsersVotedAll: true })).toBe(true);
  });

  it("pickCandidateDate tie-breaks by closest date", () => {
    const dates = getPoolDates("2026-03-10", "2026-03-12");
    const votesByDate = {
      "2026-03-10": 2,
      "2026-03-11": 2,
      "2026-03-12": 2,
    };
    const picked = pickCandidateDate(dates, votesByDate, new Date("2026-03-10T00:00:00Z"));
    expect(iso(picked!)).toBe("2026-03-10");
  });

  it("computePoolVotingProgress returns percent", () => {
    expect(computePoolVotingProgress(10, 0)).toBe(0);
    expect(computePoolVotingProgress(10, 5)).toBe(50);
    expect(computePoolVotingProgress(3, 3)).toBe(100);
  });
});
