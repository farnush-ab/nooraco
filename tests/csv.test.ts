import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsv } from "../lib/csv";

test("BOM, quoted commas and newlines, blank lines", () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","line1\nline2"\r\n\r\n'), [
    ["a", "b"],
    ["x, y", "line1\nline2"],
  ]);
});

test("semicolon delimiter is detected from the header", () => {
  assert.deepEqual(parseCsv("a;b\n1;2"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("doubled quotes", () => {
  assert.deepEqual(parseCsv('"he said ""hi"""'), [['he said "hi"']]);
});

test("toCsv starts with a BOM and round-trips", () => {
  const out = toCsv([["a,b", 'c"d', "e\nf", "سوزن"]]);
  assert.equal(out.charCodeAt(0), 0xfeff);
  assert.deepEqual(parseCsv(out), [["a,b", 'c"d', "e\nf", "سوزن"]]);
});

test("rows with only empty cells are dropped; trailing empty cell kept", () => {
  assert.deepEqual(parseCsv("a,b,\n,,\n1,2,"), [
    ["a", "b", ""],
    ["1", "2", ""],
  ]);
});
