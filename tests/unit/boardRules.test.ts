import {
  BOARD_DAYS,
  type BoardEntry,
  boardName,
  countDay,
  dayNumber,
  parseEntry,
  rankBoard,
  scoreOf,
} from "@/src/features/leaderboard/boardRules";

const entry = (id: string, recent: number[], name = id): BoardEntry => ({
  id,
  name,
  recent,
  lastDay: recent[recent.length - 1] ?? 0,
});

describe("the board's day", () => {
  it("changes at midnight in the Philippines", () => {
    const before = Date.parse("2026-12-11T15:59:59Z"); // 23:59:59 UTC+8
    const after = Date.parse("2026-12-11T16:00:00Z");
    expect(dayNumber(after)).toBe(dayNumber(before) + 1);
  });
});

describe("counting a day", () => {
  it("adds today once", () => {
    expect(countDay({ recent: [3], lastDay: 3 }, 5)).toEqual({ recent: [3, 5], lastDay: 5 });
    expect(countDay({ recent: [5], lastDay: 5 }, 5)).toBeNull();
    expect(countDay({ recent: [6], lastDay: 6 }, 5)).toBeNull();
  });

  it("keeps the last 30", () => {
    const full = Array.from({ length: BOARD_DAYS }, (_, i) => i + 1);
    const next = countDay({ recent: full, lastDay: BOARD_DAYS }, 100)!;
    expect(next.recent).toHaveLength(BOARD_DAYS);
    expect(next.recent[0]).toBe(2);
    expect(next.recent[BOARD_DAYS - 1]).toBe(100);
  });
});

describe("scores and ranks", () => {
  it("counts the last 30 days only, each once", () => {
    expect(scoreOf({ recent: [70, 71, 99, 100, 100] }, 100)).toBe(3);
    expect(scoreOf({ recent: [101] }, 100)).toBe(0);
  });

  it("ranks best first, sharing a rank on a tie, and drops the lapsed", () => {
    const board = [
      entry("c", [100], "Cara"),
      entry("a", [99, 100], "Ana"),
      entry("b", [98, 99], "Ben"),
      entry("d", [1, 2, 3], "Dee"),
    ];
    expect(rankBoard(board, 100).map((r) => [r.name, r.score, r.rank])).toEqual([
      ["Ana", 2, 1],
      ["Ben", 2, 1],
      ["Cara", 1, 3],
    ]);
  });
});

describe("names and saved entries", () => {
  it("tidies a name", () => {
    expect(boardName("  Ana   Maria ")).toBe("Ana Maria");
    expect(boardName("   ")).toBeNull();
    expect(boardName("x".repeat(40))).toHaveLength(30);
    // The cut never leaves half an emoji
    expect(boardName("x".repeat(29) + "🌱")).toBe("x".repeat(29));
  });

  it("reads an entry and ignores what is not one", () => {
    expect(parseEntry("u", { name: "A", recent: [1, "2", 3.5], lastDay: 1 })).toEqual({
      id: "u",
      name: "A",
      recent: [1],
      lastDay: 1,
      plants: [],
      wateredDay: 0,
    });
    expect(parseEntry("u", undefined)).toBeNull();
    expect(parseEntry("u", { name: 1, recent: [] })).toBeNull();
    expect(parseEntry("u", { name: "A" })).toBeNull();
  });
});
