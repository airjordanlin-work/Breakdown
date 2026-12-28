// Session screen on an iPhone-sized viewport with a faked coach socket.
// Covers what Jordan checks by hand: the top bar fits, SHOW ME works, the
// result card and captions appear, and hold-to-talk sends the right messages.
import { test, expect } from "@playwright/test";

// The first-launch tutorial is covered by its own test; everywhere else it is already seen.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("breakdown_tutorial_done", "1"));
});

// Fake the session WebSocket. Returns the list of messages the page sent,
// and a `push` function that sends a message to the page.
async function fakeCoach(page, { onMessage } = {}) {
  const sent = [];
  let route = null;
  await page.routeWebSocket(/\/api\/ws\/[^/]+$/, (ws) => {
    route = ws;
    ws.send(JSON.stringify({ type: "voice_status", available: true }));
    ws.onMessage((raw) => {
      if (typeof raw !== "string") return;
      const msg = JSON.parse(raw);
      if (msg.type === "frame") {
        // Answer every frame, or the page stops sending (backpressure).
        ws.send(JSON.stringify({ type: "frame", move_name: "cross_step", live_visibility: Array(33).fill(0.9) }));
        return;
      }
      sent.push(msg);
      onMessage?.(msg, ws);
    });
  });
  return { sent, push: (m) => route.send(JSON.stringify(m)) };
}

// The start screen comes first; "Let's go" opens the move picker, where Start begins practice.
async function openPicker(page) {
  await page.goto("/");
  await page.getByRole("button", { name: /let's go/i }).click();
}

async function startSession(page) {
  await openPicker(page);
  await page.getByRole("button", { name: /start practice/i }).click();
  // The start countdown covers the screen for a few seconds; tapping it skips it.
  await page.getByRole("dialog", { name: "Get ready" }).click();
  await expect(page.getByRole("dialog", { name: "Get ready" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Show me the move slowly" })).toBeVisible();
}

test("no pose frames are sent during the countdown", async ({ page }) => {
  let frames = 0;
  await page.routeWebSocket(/\/api\/ws\/[^/]+$/, (ws) => {
    ws.onMessage((raw) => { if (typeof raw === "string" && JSON.parse(raw).type === "frame") frames += 1; });
  });
  await openPicker(page);
  await page.getByRole("button", { name: /start practice/i }).click();
  await expect(page.getByRole("dialog", { name: "Get ready" })).toBeVisible();
  await page.waitForTimeout(2500);
  expect(frames).toBe(0);
});

test("a start countdown shows first and ends by itself", async ({ page }) => {
  await fakeCoach(page);
  await openPicker(page);
  await page.getByRole("button", { name: /start practice/i }).click();
  const count = page.getByRole("dialog", { name: "Get ready" });
  await expect(count).toBeVisible();
  await expect(count).toContainText("5");
  await expect(count).toBeHidden({ timeout: 10_000 });
});

// The three buttons along the bottom must not overlap each other.
test("Show me, the mic and Done sit side by side without overlapping", async ({ page }) => {
  await fakeCoach(page);
  await startSession(page);
  const boxes = await page.locator(".sess-bottom button").evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, bottom: r.bottom }; }));
  expect(boxes).toHaveLength(3);
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].x, `button ${i} starts after ${i - 1}`).toBeGreaterThanOrEqual(boxes[i - 1].right);
});

test("settings live behind one menu button", async ({ page }) => {
  await page.route("**/api/stt/status", (r) =>
    r.fulfill({ json: { available: true, state: "ready", reason: null } }));
  await fakeCoach(page);
  await startSession(page);
  // Nothing but the menu button shows in the top bar; the toggles are hidden until it opens.
  await expect(page.getByRole("button", { name: "Spoken cues while you dance" })).toBeHidden();
  await expect(page.getByLabel("Ask the coach")).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("button", { name: "Spoken cues while you dance" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Caption size M" })).toBeVisible();
  await page.getByRole("button", { name: /type to coach/i }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Ask the coach")).toBeVisible();
});

test("top bar fits the phone screen", async ({ page }) => {
  await fakeCoach(page);
  await startSession(page);

  const vp = page.viewportSize();
  // Read every button's position in one step: TAP FOR SOUND can disappear while we look.
  const rects = await page.locator(".sess-top button, .sess-bottom button").evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, right: r.right, w: r.width }; })
      .filter((r) => r.w > 0));
  expect(rects.length).toBeGreaterThanOrEqual(4);   // menu, Show me, mic, Done
  rects.forEach((r, i) => {
    expect(r.x, `button ${i} left edge`).toBeGreaterThanOrEqual(0);
    expect(r.right, `button ${i} right edge`).toBeLessThanOrEqual(vp.width);
  });
  // No sideways scrolling, and the bar leaves most of the screen for the camera.
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollW).toBeLessThanOrEqual(vp.width);
  const top = await page.locator(".sess-top").boundingBox();
  expect(top.height).toBeLessThan(vp.height * 0.15);
  await page.screenshot({ path: test.info().outputPath("session-top.png") });
});

test("SHOW ME asks for a demo and the overlay opens and closes", async ({ page }) => {
  const coach = await fakeCoach(page, {
    onMessage: (msg, ws) => {
      if (msg.type === "demo_request") {
        ws.send(JSON.stringify({
          type: "demo", move_id: "br_01", move_name: "cross step",
          speed: 0.5, loops: 2, seconds: 3, focus: "left knee", highlight: [],
        }));
      }
    },
  });
  await startSession(page);
  await page.getByRole("button", { name: "Show me the move slowly" }).click();
  const overlay = page.getByRole("dialog", { name: /Demo of cross step/ });
  await expect(overlay).toBeVisible();
  await expect(overlay).toContainText(/watch the left knee/i);
  expect(coach.sent.map((m) => m.type)).toContain("demo_request");
  await overlay.getByRole("button", { name: "CLOSE" }).click();
  await expect(overlay).toBeHidden();
  await expect.poll(() => coach.sent.map((m) => m.type)).toContain("demo_end");
});

test("LIVE CUES starts off and the toggle is sent to the server", async ({ page }) => {
  const coach = await fakeCoach(page);
  await startSession(page);
  await page.getByRole("button", { name: "Menu" }).click();
  const btn = page.getByRole("button", { name: "Spoken cues while you dance" });
  await expect(btn).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => coach.sent.find((m) => m.type === "live_cues")?.on).toBe(false);
  await btn.click();
  await expect(btn).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => coach.sent.filter((m) => m.type === "live_cues").pop()?.on).toBe(true);
});

test("caption, result card and missing-audio note show up", async ({ page }) => {
  const coach = await fakeCoach(page);
  await startSession(page);
  coach.push({ type: "coach_cue", cue: "Nice. Straighten the left knee.", turn_id: 1, mode: "debrief" });
  await expect(page.getByText("Straighten the left knee")).toBeVisible();
  coach.push({ type: "coach_audio_skipped", turn_id: 1, reason: "tts timed out" });
  await expect(page.getByText(/no sound for that last tip/i)).toBeVisible();
  coach.push({
    type: "rep_summary", move: "cross step", reps: 5, clean_reps: 3, best_streak: 2,
    went_well: ["hips"], fix: { joint: "left knee", fix: "straighten", checkpoint: 2, of: 4 },
  });
  const card = page.getByRole("dialog", { name: "Result of your last attempt" });
  await expect(card).toContainText(/3\s*of\s*5/);
  await expect(card).toContainText(/straighten left knee/i);
});

test("an all-clean attempt gets a cheer", async ({ page }) => {
  const coach = await fakeCoach(page);
  await startSession(page);
  coach.push({ type: "rep_summary", move: "cross step", reps: 4, clean_reps: 4, best_streak: 4, went_well: ["hips"], fix: null });
  const card = page.getByRole("dialog", { name: "Result of your last attempt" });
  await expect(card).toContainText(/4\s*of\s*4/);
  await expect(card).toContainText(/all clean/i);
  await expect(card.getByRole("button", { name: "Go again" })).toBeVisible();
});

test("start screen shows the wordmark and a big Let's go button", async ({ page }) => {
  await fakeCoach(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Breakdown" })).toBeVisible();
  const go = page.getByRole("button", { name: /let's go/i });
  const box = await go.boundingBox();
  const vp = page.viewportSize();
  expect(box.height).toBeGreaterThanOrEqual(56);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
  await expect(page.getByRole("img", { name: /one-handed freeze/i })).toBeVisible();
});

test("picker: levels, move cards and a start button that stays on screen", async ({ page }) => {
  await fakeCoach(page);
  await openPicker(page);
  await expect(page.getByRole("heading", { name: "Pick a move" })).toBeVisible();
  const levels = page.getByRole("group", { name: "Choose a level" }).getByRole("button");
  await expect(levels).toHaveText(["Starter", "Groover", "Pro"]);
  // every tap target is at least 48px
  for (const el of await levels.all()) expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(48);
  const cards = page.locator(".move-item");
  expect(await cards.count()).toBeGreaterThan(0);
  expect((await cards.first().boundingBox()).height).toBeGreaterThanOrEqual(72);
  await expect(page.locator(".move-item.selected")).toHaveCount(1);
  const start = await page.getByRole("button", { name: /start practice/i }).boundingBox();
  const vp = page.viewportSize();
  expect(start.y + start.height).toBeLessThanOrEqual(vp.height);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("button", { name: /let's go/i })).toBeVisible();
});

test("coach voice off is shown", async ({ page }) => {
  const coach = await fakeCoach(page);
  await startSession(page);
  coach.push({ type: "voice_status", available: false, reason: "Kokoro model file missing" });
  await expect(page.getByText(/coach voice is off for now/i)).toBeVisible();
  // the technical reason is only for the debug view
  await expect(page.getByText(/kokoro model file missing/i)).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: /debug info/i }).click();
  await expect(page.getByText(/kokoro model file missing/i)).toBeVisible();
});

test("hold to talk sends ptt_start then ptt_end", async ({ page, browserName }) => {
  // WebKit has no fake microphone, so the mic fails to open and the page cancels the turn.
  // Real iOS mic behavior is on the manual checklist.
  test.skip(browserName === "webkit", "no fake mic in WebKit");
  await page.route("**/api/stt/status", (r) =>
    r.fulfill({ json: { available: true, state: "ready", reason: null } }));
  const coach = await fakeCoach(page);
  await startSession(page);
  const talk = page.getByRole("button", { name: "Hold to talk to the coach" });
  await expect(talk).toBeVisible();
  const box = await talk.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(() => coach.sent.map((m) => m.type)).toContain("ptt_start");
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect.poll(() => coach.sent.map((m) => m.type)).toContain("ptt_end");
});

test("without speech to text, the mic button opens the typing box", async ({ page }) => {
  await page.route("**/api/stt/status", (r) =>
    r.fulfill({ json: { available: false, state: "off", reason: "not installed" } }));
  const coach = await fakeCoach(page);
  await startSession(page);
  // hidden until asked for
  await expect(page.getByLabel("Ask the coach")).toBeHidden();
  const talk = page.getByRole("button", { name: "Hold to talk to the coach" });
  const box0 = await talk.boundingBox();
  await page.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  const box = page.getByLabel("Ask the coach");
  await expect(box).toBeVisible();
  await box.fill("how did I do?");
  await box.press("Enter");
  await expect.poll(() => coach.sent.find((m) => m.type === "chat")?.text).toBe("how did I do?");
});

test("first launch shows a three-step tutorial once, and it can be skipped", async ({ page }) => {
  // clear the flag on the first load only, so the reload below sees what the app saved
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("tut-reset")) { sessionStorage.setItem("tut-reset", "1"); localStorage.removeItem("breakdown_tutorial_done"); }
  });
  await fakeCoach(page);
  await page.goto("/");
  const tut = page.getByRole("dialog", { name: "How it works" });
  await expect(tut).toContainText("Step 1 of 3");
  await tut.getByRole("button", { name: "Next" }).click();
  await expect(tut).toContainText("Step 2 of 3");
  await tut.getByRole("button", { name: "Next" }).click();
  await expect(tut).toContainText("Step 3 of 3");
  await tut.getByRole("button", { name: "Let's go!" }).click();
  await expect(tut).toBeHidden();
  await page.goto("/");   // seen: it does not come back by itself
  await expect(page.getByRole("button", { name: /let's go/i })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "How it works" })).toBeHidden();
  // but it can be opened again and skipped
  await page.getByRole("button", { name: "How it works" }).click();
  await page.getByRole("dialog", { name: "How it works" }).getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("dialog", { name: "How it works" })).toBeHidden();
});

test.describe("landscape phone", () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test("top bar leaves room for the camera", async ({ page }) => {
    await fakeCoach(page);
    await startSession(page);
    const top = await page.locator(".sess-top").boundingBox();
    expect(top.height).toBeLessThan(390 * 0.35);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(844);
  });
});
