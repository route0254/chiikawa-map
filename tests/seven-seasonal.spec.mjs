import { test, expect } from "@playwright/test";

const special = "/seven-chiikawa.html";
const active = new Date("2026-12-01T12:00:00+09:00");
const expired = new Date("2027-01-16T00:00:00+09:00");

test("temporary special link works from main, list, legal, and nested spot pages", async ({ page }) => {
  await page.clock.setFixedTime(active);
  for (const path of ["/", "/collaborations.html", "/terms.html", "/spot/baby-castella-kyoto-nishiki/"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#seven-seasonal-link")).toHaveAttribute("href", new RegExp(special + "$"));
  }
  await page.locator("#seven-seasonal-link").click();
  await expect(page).toHaveURL(new RegExp(special + "$"));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ちいかわコラボ");
  await page.clock.setFixedTime(expired);
  await page.goto("/terms.html");
  await expect(page.locator('script[src="./seasonal-banner.js"]')).toHaveCount(1);
  await expect(page.locator("#seven-seasonal-link")).toHaveCount(0);
});

test("product list is mobile friendly with JST status, filters, and official links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.clock.setFixedTime(active);
  await page.goto(special);
  const cards = page.locator(".tile");
  await expect(cards).toHaveCount(40);
  await expect(page.locator("figure.product-photo:visible img")).toHaveCount(10);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator("figure.product-photo figcaption")).toHaveText(
    Array(10).fill("写真：ちい活マップ ／ キャラクター：©nagano")
  );
  const photos = await cards.evaluateAll(all => all.flatMap(card => [...card.querySelectorAll("figure.product-photo img")].map(img => [card.dataset.productId, img.getAttribute("src"), img.naturalWidth])));
  expect(photos).toEqual([
    ["20261130-01", "photos/seven-2026-winter/hachiware-tortilla-clean.webp", 720],
    ["20261201-01", "photos/seven-2026-winter/omelette-rice-clean.webp", 720],
    ["20261201-02", "photos/seven-2026-winter/broccoli-salad.webp", 720],
    ["20261201-03", "photos/seven-2026-winter/mushroom-soup-closeup.webp", 720],
    ["20261201-04", "photos/seven-2026-winter/momonga-omelet.webp", 720],
    ["20261201-05", "photos/seven-2026-winter/berry-smoothie-clean.webp", 720],
    ["20261202-01", "photos/seven-2026-winter/haitoku-ramen-clean.webp", 720],
    ["20261202-02", "photos/seven-2026-winter/butamen-thick-noodle-snack.webp", 720],
    ["20261202-03", "photos/seven-2026-winter/cut-yocchan-clean.webp", 720],
    ["20261202-04", "photos/seven-2026-winter/lucky-mayo-okaki.webp", 720]
  ]);
  expect(await cards.evaluateAll(all => all.every(card => card.querySelector('.actions a[href^="https://"]')))).toBeTruthy();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByLabel("LINE対象商品だけ").check();
  expect(await page.locator(".tile:visible").evaluateAll(all => all.length > 0 && all.every(card => card.dataset.line === "yes"))).toBeTruthy();
  await page.getByLabel("開始済みだけ").check();
  expect(await page.locator(".tile:visible").evaluateAll(all => all.length > 0 && all.every(card => card.dataset.state === "live"))).toBeTruthy();
  await page.locator('.quick a[href="#d2026-12-12"]').click();
  await expect(page.locator("#d2026-12-12")).toBeVisible();
  const mug = page.locator('[data-product-id="20261203-02"]').locator(".state");
  for (const [time, label] of [["10:00", "開始前"], ["10:01", "予約"]]) {
    await page.clock.setFixedTime(new Date(`2026-12-03T${time}:00+09:00`));
    await page.reload();
    await expect(mug).toContainText(label);
  }
});

test("superseded product photo filenames are not served", async ({ request }) => {
  const names = ["haitoku-ramen", "omelette-rice", "berry-smoothie", "cut-yocchan", "hachiware-tortilla"];
  const statuses = await Promise.all(names.map(async name =>
    (await request.get("/photos/seven-2026-winter/" + name + ".webp")).status()
  ));
  expect(statuses).toEqual(Array(names.length).fill(404));
});

test("only loaded local photos appear in the matching card", async ({ page }) => {
  const entries = {
    "20261130-01": [
      { src: "photos/test.png", alt: "テスト用の撮影写真" },
      { src: "photos/broken.png", alt: "表示しない" },
      { src: "https://example.invalid/remote.png", alt: "表示しない" }
    ]
  };
  await page.route("**/seven-chiikawa.html", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /id="product-photos">[\s\S]*?<\/script>/,
      'id="product-photos">' + JSON.stringify(entries) + '</script>'
    );
    await route.fulfill({ response, body });
  });
  await page.route("**/photos/test.png", route => route.fulfill({
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=", "base64")
  }));
  await page.route("**/photos/broken.png", route => route.fulfill({ status: 404 }));
  await page.goto(special);
  await expect(page.locator('[data-product-id="20261130-01"] img')).toBeVisible();
  await expect(page.locator("figure.product-photo")).toHaveCount(1);
  await expect(page.getByAltText("テスト用の撮影写真")).toBeVisible();
});

test("the tortilla shows both regional dates and does not announce outside Kanto early", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.clock.setFixedTime(new Date("2026-12-01T23:59:00+09:00"));
  await page.goto(special);
  const wrap = page.locator('[data-product-id="20261130-01"]');
  await expect(wrap.locator(".state")).toHaveText("関東で順次発売中");
  await expect(wrap.locator(".region-row")).toHaveText([/関東（東京・埼玉など）.*11\/30/, /関東以外（沖縄を除く）.*12\/2/]);
  await expect(wrap.locator(".region-note")).toContainText("沖縄は販売対象外");
  await expect(page.locator("#status-note a")).toHaveAttribute("href", /faq\.sej\.co\.jp/);
  await expect(page.locator('[data-product-id="20261201-02"] .actions a[href*="/products/a/item/"]')).toHaveCount(2);
  await page.clock.setFixedTime(new Date("2026-12-02T00:00:00+09:00"));
  await page.reload();
  await expect(wrap.locator(".state")).toHaveText("順次発売中");
});

test("the salad lists all three overlapping sales areas and both official products", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/seven-chiikawa.html#d2026-12-01");
  const salad = page.locator('[data-product-id="20261201-02"]');
  await expect(salad).toContainText("埼玉県・大阪府・和歌山県は、両品番の販売地域に含まれます");
  await expect(salad.getByRole("link", { name: /対象地域①/ })).toHaveAttribute("href", "https://www.sej.co.jp/products/a/item/106220/");
  await expect(salad.getByRole("link", { name: /対象地域②/ })).toHaveAttribute("href", "https://www.sej.co.jp/products/a/item/106223/");
});

test("the Chiikawa ehomaki cards show both reservation methods and local cutoffs", async ({ page }) => {
  const group = page.locator("#d2026-12-21");
  const cards = group.locator(".tile");
  for (const [time, label] of [
    ["2026-12-21T10:00:59+09:00", "開始前"],
    ["2026-12-21T10:01:00+09:00", "予約受付中"],
    ["2027-01-30T10:29:00+09:00", "予約受付終了"],
  ]) {
    await page.clock.setFixedTime(new Date(time));
    await page.goto(special, { waitUntil: "domcontentloaded" });
    await expect(cards).toHaveCount(2);
    await expect(group.locator(".state")).toHaveText(Array(2).fill(label));
  }
  await expect(group.locator(".linebadge")).toHaveText(Array(2).fill("LINE対象外"));
  for (const card of await cards.all()) {
    await expect(card).toContainText("店頭締切：2027/1/29");
    await expect(card).toContainText("7NOW締切：2027/1/30 10:29");
    await expect(card).toContainText("受取：2027/2/1〜2/3");
    await expect(card.getByRole("link", { name: /公式で商品画像/ })).toHaveAttribute("href", /sej\.co\.jp\/products\/ehomaki\//);
  }
});

test("sold-out mugs and the separate X campaign have the right states", async ({ page }) => {
  const mugs = page.locator('[data-close-observed]');
  const light = page.locator('[data-product-id="seven-x-bun-light"]');
  await page.clock.setFixedTime(new Date("2026-12-04T09:00:00+09:00"));
  await page.goto(special);
  await expect(mugs).toHaveCount(3);
  await expect(mugs.locator(".state")).toHaveText(Array(3).fill("予約受付終了"));
  await expect(light.locator(".state")).toHaveText("応募受付中");
  await expect(light).toContainText("12/9（水）23:59");
  await expect(light).toContainText("LINEとは別");
  await expect(light.getByRole("link")).toHaveAttribute("href", "https://www.sej.co.jp/cmp/fr_ck2612.html");
  await page.getByLabel("開始済みだけ").check();
  await expect(mugs.first()).toBeHidden();
  await expect(light).toBeVisible();
  await page.getByLabel("LINE対象商品だけ").check();
  await expect(light).toBeHidden();
  await page.clock.setFixedTime(new Date("2026-12-10T00:00:00+09:00"));
  await page.reload();
  await expect(light.locator(".state")).toHaveText("応募受付終了");
});

test("the AnyMy lottery links to official store search and separates its chance prize from LINE", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.clock.setFixedTime(new Date("2026-12-11T23:59:59+09:00"));
  await page.goto(special + "#d2026-12-12");
  const card = page.locator('[data-product-id="20261212-01"]');
  await expect(card.locator(".state")).toHaveText("開始前");
  await expect(card.locator(".linebadge")).toHaveText("LINE対象外");
  await expect(card).toContainText("販売開始〜2027/1/11");
  await expect(card).toContainText("抽選で100名");
  await expect(card).toContainText("セブンのLINEキャンペーンとは別");
  await expect(card.getByRole("link", { name: /取扱店を探す/ })).toHaveAttribute("href", "https://anymy.jp/kuji/location-search?project_id=31");
  await expect(card.getByRole("link", { name: /景品・応募案内/ })).toHaveAttribute("href", "https://anymy.jp/kuji/projects/31");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByLabel("LINE対象商品だけ").check();
  await expect(card).toBeHidden();
  await page.getByLabel("LINE対象商品だけ").uncheck();
  await page.clock.setFixedTime(new Date("2026-12-12T00:00:00+09:00"));
  await page.reload();
  await expect(card.locator(".state")).toHaveText("店舗ごとに順次発売");
});
