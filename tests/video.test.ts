import { test } from "node:test";
import assert from "node:assert/strict";
import { videoEmbed } from "../lib/video";

test("aparat, youtube and mp4 links become embeds; anything else shows nothing", () => {
  assert.deepEqual(videoEmbed("https://www.aparat.com/v/abc123"), { kind: "iframe", src: "https://www.aparat.com/video/video/embed/videohash/abc123/vt/frame" });
  assert.deepEqual(videoEmbed("https://youtu.be/dQw4w9WgXcQ"), { kind: "iframe", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
  assert.deepEqual(videoEmbed("https://m.youtube.com/watch?v=dQw4w9WgXcQ"), { kind: "iframe", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
  assert.deepEqual(videoEmbed("https://cdn.example.com/a/b.mp4"), { kind: "file", src: "https://cdn.example.com/a/b.mp4" });
  assert.equal(videoEmbed(""), null);
  assert.equal(videoEmbed("https://aparat.com/"), null);
  assert.equal(videoEmbed("not a url"), null);
});
