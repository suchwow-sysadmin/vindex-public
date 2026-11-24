import { expect, test } from "bun:test";
import { normalize } from "../src/cite-check";

test("normalize strips markup so an excerpt can be found in a fetched page", () => {
  const html = "<p>he shall take&nbsp;Care that the <i>Laws</i>\n be faithfully executed</p><script>var x = '<b>';</script>";
  expect(normalize(html)).toContain(normalize("he shall take Care that the Laws be faithfully executed"));
});
test("normalize treats curly and straight quotes alike", () => {
  expect(normalize("Humphrey’s Executor")).toBe("Humphrey's Executor");
});
test("normalize does not invent a match", () => {
  expect(normalize("<p>shall take care</p>")).not.toContain("faithfully executed");
});
