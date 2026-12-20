import { chooseOrphans, MAX_DELETES_PER_RUN } from "../../api/_lib/orphans";

const uids = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`);

describe("chooseOrphans", () => {
  it("deletes the few gardens with no login", () => {
    expect(chooseOrphans(100, ["a", "b"])).toEqual(["a", "b"]);
    expect(chooseOrphans(3, ["a", "b"])).toEqual(["a", "b"]);
  });

  it("deletes nothing when there are none", () => {
    expect(chooseOrphans(100, [])).toEqual([]);
  });

  it("refuses a run that would delete a large share of all gardens", () => {
    expect(chooseOrphans(100, uids(26))).toBeNull();
    expect(chooseOrphans(100, uids(25))).toHaveLength(25);
  });

  it("deletes a bounded number per run", () => {
    expect(chooseOrphans(5000, uids(500))).toHaveLength(MAX_DELETES_PER_RUN);
  });
});
