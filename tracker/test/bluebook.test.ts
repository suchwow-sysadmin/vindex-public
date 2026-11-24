// Expected strings come from Bluebook citation form, written before the renderer existed.
import { describe, expect, test } from "bun:test";
import { renderBluebook } from "../src/bluebook";

const cases: [string, string, Record<string, unknown>, string][] = [
  ["article, section, clause", "constitution", { article: 1, section: 9, clause: 8 }, "U.S. Const. art. I, § 9, cl. 8"],
  ["article and section", "constitution", { article: 2, section: 3 }, "U.S. Const. art. II, § 3"],
  ["amendment with section", "constitution", { amendment: 14, section: 1 }, "U.S. Const. amend. XIV, § 1"],
  ["amendment alone", "constitution", { amendment: 5 }, "U.S. Const. amend. V"],
  ["single statute section", "statute", { title: 18, code: "U.S.C.", sections: "202" }, "18 U.S.C. § 202"],
  ["statute section range", "statute", { title: 2, code: "U.S.C.", sections: "681", sections_to: "688" }, "2 U.S.C. §§ 681–688"],
  ["statute subsection", "statute", { title: 8, code: "U.S.C.", sections: "1225(b)(1)" }, "8 U.S.C. § 1225(b)(1)"],
  ["statute chapter", "statute", { title: 44, code: "U.S.C.", chapter: "31" }, "44 U.S.C. ch. 31"],
  ["Supreme Court case", "case", { case_name: "Humphrey's Executor v. United States", volume: 295, reporter: "U.S.", page: 602, year: 1935 }, "Humphrey's Executor v. United States, 295 U.S. 602 (1935)"],
  ["lower court case", "case", { case_name: "Example v. Sample", volume: 123, reporter: "F.3d", page: 456, court: "9th Cir.", year: 1997 }, "Example v. Sample, 123 F.3d 456 (9th Cir. 1997)"],
];

describe("renderBluebook", () => {
  for (const [name, type, parts, want] of cases) {
    test(name, () => expect(renderBluebook(type, parts)).toBe(want));
  }
  test("parts that cannot form a citation throw", () => {
    expect(() => renderBluebook("statute", { title: 5 })).toThrow();
    expect(() => renderBluebook("constitution", { section: 2 })).toThrow();
    expect(() => renderBluebook("case", { case_name: "X v. Y", volume: 1 })).toThrow();
  });
});
