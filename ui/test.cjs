const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1370, height: 950 } });
    p.setDefaultTimeout(6000);
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(process.env.TEST_URL || "http://127.0.0.1:8010");
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await btn("Flagged 1").waitFor();
    await p.evaluate(() => document.fonts.ready);
    await p.locator(".counts button").nth(1).click();
    assert.equal(await p.locator(".card").count(), 2);
    await btn("All 6").click();
    await btn("Evaluation").click();
    await p.getByText("Synthetic evaluation").waitFor();
    assert.equal(await p.locator("dialog progress").count(), 4);
    await p.screenshot({ path: "/tmp/is-eval.png" });
    await btn("Close").click();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({ path: "/tmp/is-mobile.png", fullPage: true });
    await btn("Line 2").click();
    await p.locator("mark").waitFor();
    await btn("Scorecard").click();
    await p.setViewportSize({ width: 1370, height: 950 });
    await p.evaluate(() => window.scrollTo(0, 0));
    await btn("Line 2").click();
    assert((await p.locator("mark").innerText()).includes("reconciliation"));
    assert(await p.getByText("Approve notes", { exact: false }).isDisabled());
    await p.screenshot({ path: "/tmp/is-ui.png" });
    for (const el of await btn("Include").all()) await el.click();
    await btn("Flagged 1").click();
    await btn("Exclude").click();
    await p.getByText("Approve notes", { exact: false }).click();
    await p.locator("[name=reviewer]").fill("Test reviewer");
    await p.locator("[type=checkbox]").check();
    await btn("Confirm approval").click();
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      btn("Export approved notes").click(),
    ]);
    const notes = JSON.parse(require("fs").readFileSync(await dl.path()));
    assert.equal(notes.evidence.length, 5);
    assert.equal(notes.excluded.length, 1);
    await btn("New interview").click();
    await p
      .getByLabel("Transcript", { exact: true })
      .fill("A: I built a data service.\nBad line");
    await p.getByLabel("Review speaker").selectOption("A");
    await btn("Analyse transcript").click();
    await p.getByRole("alert").waitFor();
    await p
      .getByLabel("Transcript", { exact: true })
      .fill("A: I built a data service.");
    await btn("Analyse transcript").click();
    await btn("Line 1").waitFor();
    assert.equal(await btn("Export approved notes").count(), 0);
    await p.setViewportSize({ width: 390, height: 840 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await btn("Evaluation").click();
    await p.getByText("Synthetic evaluation").waitFor();
    assert.deepEqual(errs, []);
    console.log(
      "PASS desktop, source link, review gate, export, error recovery, mobile width, evaluation",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
