import { sha256Hex } from "@/src/utils/sha256";
import { createHash } from "crypto";

it("matches the standard SHA-256", () => {
  const inputs = ["", "abc", "alice", "Wq3xZ9k2LmN8pQ4rS6tU1vY5aB7c", "x".repeat(55), "x".repeat(56), "x".repeat(200), "José 🌱"];
  for (const input of inputs) {
    expect(sha256Hex(input)).toBe(createHash("sha256").update(input, "utf8").digest("hex"));
  }
});
