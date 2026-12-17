import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { petView } from "../src/views/pet.js";
import { createEggProfile } from "../src/services/pet-rules.js";

const root = path.resolve(import.meta.dirname, "..");

function hatchedProfile(now) {
  return {
    ...createEggProfile(now),
    stage: "baby",
    name: "泡泡",
    eggTaps: 3,
    status: "healthy",
    hatchedAt: now.toISOString(),
    lastEffectiveCareAt: now.toISOString(),
    needsUpdatedAt: now.toISOString(),
  };
}

function petState(profile) {
  return {
    petProfile: profile,
    petCareLog: [],
    petAction: "",
    petIdleAction: "walk",
    petMessage: "",
  };
}

test("pet view enters a non-interactive sleeping state at night", () => {
  const profile = hatchedProfile(new Date(2026, 10, 1, 20, 0));
  const html = petView(petState(profile), new Date(2026, 10, 1, 22, 0));
  assert.match(html, /睡觉中/);
  assert.match(html, /pet-sleeping/);
  assert.match(html, /animations\/sleep\.png/);
  assert.match(html, /22:00–06:30/);
  assert.doesNotMatch(html, /data-action="pet-care"/);
});

test("pet view resumes care controls at 06:30", () => {
  const profile = hatchedProfile(new Date(2026, 10, 1, 20, 0));
  const html = petView(petState(profile), new Date(2026, 10, 2, 6, 30));
  assert.doesNotMatch(html, /睡觉中/);
  assert.doesNotMatch(html, /pet-sleeping/);
  assert.match(html, /data-action="pet-care"/);
});

test("pet view caps visual size and exposes responsive stage measurements", () => {
  const now = new Date(2026, 10, 1, 20, 0);
  const profile = {
    ...hatchedProfile(now),
    weightKg: 12,
  };
  const html = petView(petState(profile), now);
  assert.match(html, /--pet-scale:0\.85/);
  assert.match(html, /--pet-width-cqh:56\.10cqh/);
  assert.match(html, /--pet-sprite-height:70\.13cqh/);
});

test("pet sprite layout is fluid and walk distance stays inside the stage", () => {
  const css = fs.readFileSync(
    path.join(root, "src/styles/main.css"),
    "utf8",
  );
  assert.match(css, /container-type:\s*size/);
  assert.match(css, /min\(390px,\s*88cqw,\s*66cqh\)/);
  assert.match(css, /aspect-ratio:\s*4\s*\/\s*5/);
  assert.match(css, /background-size:\s*600%\s+100%/);
  assert.match(css, /animation-timing-function:\s*steps\(1,\s*end\)/);
  assert.match(css, /background-position-x:\s*100%/);
  assert.match(css, /var\(--pet-roam-distance/);
});
