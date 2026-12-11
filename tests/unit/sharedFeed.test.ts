// The "From your Brethren" feed: only your connections' shares are asked for,
// so nobody else's can take up room in it.

import { loadSharedWithMe, type Connection } from "@/src/services/connections";
import { auth } from "@/src/services/firebase";

type Filter = [field: string, op: string, value: any];
type Query = { filters: Filter[]; max: number };

let mockShares: { id: string; authorId: string; createdAt: number; visibleTo: string[] }[] = [];
const mockQueries: Query[] = [];
let mockError: { code: string } | null = null; // thrown by authorId queries

jest.mock("firebase/firestore", () => ({
  collection: () => ({}),
  where: (field: string, op: string, value: unknown) => ({ filter: [field, op, value] }),
  orderBy: () => ({}),
  limit: (max: number) => ({ max }),
  query: (_: unknown, ...parts: { filter?: Filter; max?: number }[]) => ({
    filters: parts.flatMap((p) => (p.filter ? [p.filter] : [])),
    max: parts.find((p) => p.max)!.max,
  }),
  getDocs: async (q: Query) => {
    mockQueries.push(q);
    if (mockError && q.filters.some(([f]) => f === "authorId")) throw mockError;
    const docs = mockShares
      .filter((s) =>
        q.filters.every(([field, op, value]) =>
          op === "in"
            ? value.includes((s as any)[field])
            : (s as any)[field].includes(value),
        ),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, q.max)
      .map(({ id, ...data }) => ({ id, data: () => data }));
    return { docs };
  },
}));

const friend = (uid: string): Connection => ({ id: uid, uid, name: uid, createdAt: 1 });
const share = (id: string, authorId: string, createdAt: number) => ({
  id, authorId, createdAt, visibleTo: ["me"],
});
const ids = async (max: number, friends: Connection[]) =>
  (await loadSharedWithMe(max, friends)).map((s) => s.id);

beforeEach(() => {
  (auth as any).currentUser = { uid: "me", email: "me@example.com" };
  mockShares = [];
  mockQueries.length = 0;
  mockError = null;
});

it("isn't crowded out by shares from people you aren't connected to", async () => {
  mockShares = [
    share("old", "ann", 1),
    ...Array.from({ length: 50 }, (_, i) => share(`x${i}`, "stranger", 100 + i)),
  ];
  expect(await ids(5, [friend("ann")])).toEqual(["old"]);
});

it("asks in groups of 30 and merges them newest first", async () => {
  const friends = Array.from({ length: 65 }, (_, i) => friend(`f${i}`));
  mockShares = [share("a", "f0", 1), share("b", "f64", 3), share("c", "f31", 2)];
  expect(await ids(2, friends)).toEqual(["b", "c"]);
  expect(mockQueries.map((q) => q.filters.find(([f]) => f === "authorId")![2].length))
    .toEqual([30, 30, 5]);
});

it("asks nothing when you have no connections", async () => {
  expect(await ids(5, [])).toEqual([]);
  expect(mockQueries).toHaveLength(0);
});

it("still loads while the index it needs isn't there yet", async () => {
  mockError = { code: "failed-precondition" };
  mockShares = [share("a", "ann", 1), share("x", "stranger", 2)];
  expect(await ids(5, [friend("ann")])).toEqual(["a"]);
});

it("reports other failures", async () => {
  mockError = { code: "unavailable" };
  await expect(loadSharedWithMe(5, [friend("ann")])).rejects.toEqual(mockError);
});
