import {
  expect,
  test
} from "@playwright/test";
import {
  readFile
} from "node:fs/promises";
import {
  dirname,
  resolve
} from "node:path";
import {
  fileURLToPath
} from "node:url";
import locationUtils from "../location-utils.js";


const projectDirectory =
  resolve(
    dirname(
      fileURLToPath(
        import.meta.url
      )
    ),
    ".."
  );


const TEST_NOW =
  new Date(
    "2026-09-01T03:00:00.000Z"
  );


const localMapAssets = [
  {
    url:
      "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
    path:
      "node_modules/leaflet/dist/leaflet.css",
    contentType:
      "text/css"
  },
  {
    url:
      "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
    path:
      "node_modules/leaflet/dist/leaflet.js",
    contentType:
      "text/javascript"
  },
  {
    url:
      "https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.css",
    path:
      "node_modules/leaflet.markercluster/dist/MarkerCluster.css",
    contentType:
      "text/css"
  },
  {
    url:
      "https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js",
    path:
      "node_modules/leaflet.markercluster/dist/leaflet.markercluster.js",
    contentType:
      "text/javascript"
  }
];


const transparentTile =
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  );


test.beforeEach(
  async ({ page }) => {
    await page.clock.setFixedTime(
      TEST_NOW
    );

    for (
      const asset of
      localMapAssets
    ) {
      await page.route(
        asset.url,
        async route => {
          await route.fulfill({
            body:
              await readFile(
                resolve(
                  projectDirectory,
                  asset.path
                )
              ),
            contentType:
              asset.contentType,
            status:
              200
          });
        }
      );
    }

    for (
      const tilePattern of [
        "https://tile.openstreetmap.org/**",
        "https://tiles.stadiamaps.com/**"
      ]
    ) {
      await page.route(
        tilePattern,
        async route => {
          await route.fulfill({
            body:
              transparentTile,
            contentType:
              "image/png",
            status:
              200
          });
        }
      );
    }

    page.on(
      "pageerror",
      error => {
        console.error(
          "Browser page error:",
          error.stack ||
          error.message
        );
      }
    );
  }
);


async function waitForSpots(
  page
) {
  const resultCount =
    page.locator(
      "#result-count"
    );

  await expect(
    resultCount
  ).toHaveText(
    /^\d+件表示$/
  );

  const visibleCount =
    Number(
      (
        await resultCount.textContent()
      ).replace(
        "件表示",
        ""
      )
    );

  expect(
    visibleCount
  ).toBeGreaterThan(0);

  await page.waitForTimeout(500);

  return visibleCount;
}


async function waitForOfficialCurrent(
  page
) {
  const summary =
    page.locator(
      "#current-result-summary"
    );

  await expect(summary).toHaveText(
    /^\d+件を表示しています。$/
  );

  const count =
    Number(
      (
        await summary.textContent()
      ).replace(
        /件を表示しています。$/,
        ""
      )
    );

  expect(count).toBeGreaterThan(0);

  return count;
}


async function expectMinTouchTarget(
  page,
  selector
) {
  const box =
    await page.locator(
      selector
    ).first().boundingBox();

  expect(
    box,
    selector +
    "が表示されていること"
  ).not.toBeNull();

  expect(
    box.width,
    selector +
    "の幅"
  ).toBeGreaterThanOrEqual(44);

  expect(
    box.height,
    selector +
    "の高さ"
  ).toBeGreaterThanOrEqual(44);
}


async function getDuplicateLayoutAudit(
  page,
  spotIds
) {
  return page.evaluate(
    ids => {
      const directions = [
        "top",
        "right",
        "bottom",
        "left"
      ];

      const items =
        ids.map(
          id => {
            const marker =
              document.querySelector(
                '.spot-marker[data-spot-id="' +
                id +
                '"]'
              )
                ?.getBoundingClientRect();

            const labelElement =
              document.querySelector(
                '.spot-name-label-duplicate[data-spot-id="' +
                id +
                '"]'
              );

            const label =
              labelElement
                ?.getBoundingClientRect();

            const direction =
              directions.find(
                value =>
                  labelElement
                    ?.classList
                    .contains(
                      "spot-name-label-" +
                      value
                    )
              );

            return {
              direction,
              label: {
                bottom:
                  label.bottom,
                left:
                  label.left,
                right:
                  label.right,
                top:
                  label.top
              },
              marker: {
                x:
                  marker.left +
                  marker.width / 2,
                y:
                  marker.top +
                  marker.height / 2
              }
            };
          }
        );

      const center = {
        x:
          items.reduce(
            (sum, item) =>
              sum + item.marker.x,
            0
          ) / items.length,
        y:
          items.reduce(
            (sum, item) =>
              sum + item.marker.y,
            0
          ) / items.length
      };

      const labelOverlaps = [];

      for (
        let firstIndex = 0;
        firstIndex < items.length;
        firstIndex++
      ) {
        for (
          let secondIndex =
            firstIndex + 1;
          secondIndex < items.length;
          secondIndex++
        ) {
          const first =
            items[firstIndex].label;

          const second =
            items[secondIndex].label;

          const overlapWidth =
            Math.max(
              0,
              Math.min(
                first.right,
                second.right
              ) -
              Math.max(
                first.left,
                second.left
              )
            );

          const overlapHeight =
            Math.max(
              0,
              Math.min(
                first.bottom,
                second.bottom
              ) -
              Math.max(
                first.top,
                second.top
              )
            );

          if (
            overlapWidth *
            overlapHeight > 0
          ) {
            labelOverlaps.push([
              firstIndex,
              secondIndex
            ]);
          }
        }
      }

      const segments =
        items.map(
          item => {
            if (
              item.direction ===
                "top"
            ) {
              return {
                axis: "vertical",
                fixed:
                  item.marker.x,
                from:
                  item.label.bottom,
                to:
                  item.marker.y
              };
            }

            if (
              item.direction ===
                "bottom"
            ) {
              return {
                axis: "vertical",
                fixed:
                  item.marker.x,
                from:
                  item.marker.y,
                to:
                  item.label.top
              };
            }

            if (
              item.direction ===
                "left"
            ) {
              return {
                axis: "horizontal",
                fixed:
                  item.marker.y,
                from:
                  item.label.right,
                to:
                  item.marker.x
              };
            }

            return {
              axis: "horizontal",
              fixed:
                item.marker.y,
              from:
                item.marker.x,
              to:
                item.label.left
            };
          }
        );

      const isBetween =
        (
          value,
          first,
          second
        ) =>
          value >=
            Math.min(
              first,
              second
            ) &&
          value <=
            Math.max(
              first,
              second
            );

      const lineCrossings = [];

      for (
        let firstIndex = 0;
        firstIndex < segments.length;
        firstIndex++
      ) {
        for (
          let secondIndex =
            firstIndex + 1;
          secondIndex < segments.length;
          secondIndex++
        ) {
          const first =
            segments[firstIndex];

          const second =
            segments[secondIndex];

          let crosses = false;

          if (
            first.axis ===
            second.axis
          ) {
            crosses =
              Math.abs(
                first.fixed -
                second.fixed
              ) < 0.5 &&
              Math.max(
                Math.min(
                  first.from,
                  first.to
                ),
                Math.min(
                  second.from,
                  second.to
                )
              ) <=
              Math.min(
                Math.max(
                  first.from,
                  first.to
                ),
                Math.max(
                  second.from,
                  second.to
                )
              );
          } else {
            const vertical =
              first.axis ===
                "vertical"
                ? first
                : second;

            const horizontal =
              first.axis ===
                "horizontal"
                ? first
                : second;

            crosses =
              isBetween(
                vertical.fixed,
                horizontal.from,
                horizontal.to
              ) &&
              isBetween(
                horizontal.fixed,
                vertical.from,
                vertical.to
              );
          }

          if (crosses) {
            lineCrossings.push([
              firstIndex,
              secondIndex
            ]);
          }
        }
      }

      const outward =
        items.every(
          item => {
            if (
              item.direction ===
                "top"
            ) {
              return item.marker.y <=
                center.y;
            }

            if (
              item.direction ===
                "bottom"
            ) {
              return item.marker.y >=
                center.y;
            }

            if (
              item.direction ===
                "left"
            ) {
              return item.marker.x <=
                center.x;
            }

            return item.marker.x >=
              center.x;
          }
        );

      return {
        directions:
          items.map(
            item =>
              item.direction
          ),
        labelOverlaps,
        lineCrossings,
        outward
      };
    },
    spotIds
  );
}


test(
  "地図と一覧を切り替え、一覧DOMは必要な時だけ生成する",
  async ({ page }) => {
    await page.goto("/");

    const visibleCount =
      await waitForSpots(page);

    await expect(
      page.locator(
        ".spot-list-card"
      )
    ).toHaveCount(0);

    await page.locator(
      "#list-view-button"
    ).click();

    await expect(
      page.locator(
        "#spot-list-panel"
      )
    ).toBeVisible();

    await expect(
      page.locator(
        ".spot-list-card"
      )
    ).toHaveCount(
      visibleCount
    );

    await page.locator(
      "#map-view-button"
    ).click();

    await expect(
      page.locator(
        ".spot-list-card"
      )
    ).toHaveCount(0);
  }
);


test(
  "検索から詳細を開き、報告リンクとフォーカス復帰を利用できる",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    const search =
      page.locator(
        "#spot-search"
      );

    await search.fill("東京");

    const firstSuggestion =
      page.locator(
        ".search-suggestion"
      ).first();

    await expect(
      firstSuggestion
    ).toBeVisible();

    await firstSuggestion.click();

    const detailPanel =
      page.locator(
        "#spot-detail-panel"
      );

    await expect(
      detailPanel
    ).toBeVisible();

    await expect(
      detailPanel
    ).toBeFocused();

    await expect(
      detailPanel.locator(
        "#spot-detail-title"
      )
    ).not.toBeEmpty();

    await expect(
      detailPanel.locator(
        ".spot-report-link"
      )
    ).toHaveAttribute(
      "href",
      /github\.com\/route0254\/chiikawa-map\/issues\/new/
    );

    await expect(
      detailPanel.locator(
        ".spot-map-button"
      )
    ).toBeVisible();

    await expect(
      detailPanel.locator(
        ".spot-map-button"
      )
    ).toHaveAttribute(
      "href",
      /^https?:\/\//
    );

    await expect(
      detailPanel.locator(
        ".spot-map-button"
      )
    ).toHaveAttribute(
      "target",
      "_blank"
    );

    await expect(
      detailPanel.locator(
        ".spot-map-button"
      )
    ).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );

    await page.locator(
      "#detail-close"
    ).click();

    await expect(search).toBeFocused();
  }
);


test(
  "地図検索でカナ・全角半角・空白の表記差を吸収する",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    const search =
      page.locator("#spot-search");

    await search.fill(
      "ﾁｲｶﾜﾗﾝﾄﾞ　大阪梅田店"
    );

    await expect(
      page.locator(
        ".search-suggestion"
      ).filter({
        hasText:
          "ちいかわらんど 大阪梅田店"
      }).first()
    ).toBeVisible();

    await search.fill(
      "ながの まーけっと"
    );

    await expect(
      page.locator(
        ".search-suggestion"
      ).filter({
        hasText:
          "ナガノマーケット"
      }).first()
    ).toBeVisible();
  }
);


test(
  "適用中の条件を表示し、ゼロ件から全件表示へ戻せる",
  async ({ page }) => {
    await page.goto("/");

    const visibleCount =
      await waitForSpots(page);

    const search =
      page.locator(
        "#spot-search"
      );

    await search.fill(
      "存在しないスポット名12345"
    );

    await expect(
      page.locator(
        "#result-count"
      )
    ).toHaveText("0件表示");

    await expect(
      page.locator(
        "#active-filter-summary"
      )
    ).toBeVisible();

    await expect(
      page.locator(
        "#active-filter-list"
      )
    ).toContainText(
      "存在しないスポット名12345"
    );

    await expect(
      page.locator(
        "#no-results"
      )
    ).toBeVisible();

    await page.locator(
      "#no-results-reset"
    ).click();

    await expect(search).toHaveValue("");
    await expect(search).toBeFocused();

    await expect(
      page.locator(
        "#result-count"
      )
    ).toHaveText(
      visibleCount +
      "件表示"
    );

    await expect(
      page.locator(
        "#active-filter-summary"
      )
    ).toBeHidden();

    await expect(
      page.locator(
        "#no-results"
      )
    ).toBeHidden();
  }
);


test(
  "目的別と3段階の確度を組み合わせ、旧共有URLも維持する",
  async ({ page }) => {
    const naganoSpots =
      JSON.parse(
        await readFile(
          resolve(
            projectDirectory,
            "data/nagano-spots.json"
          ),
          "utf8"
        )
      );

    const getEvidenceLevel =
      spot =>
        spot.evidenceStatus ===
        "confirmed"
          ? "confirmed"
          : String(
              spot.evidenceNote || ""
            ).startsWith(
              "【推定・高確度】"
            )
            ? "high"
            : "caution";

    const highFoodCount =
      naganoSpots.filter(
        spot =>
          spot.placeType === "food" &&
          getEvidenceLevel(spot) ===
            "high"
      ).length;

    const inferredFoodCount =
      naganoSpots.filter(
        spot =>
          spot.placeType === "food" &&
          spot.evidenceStatus ===
            "inferred"
      ).length;

    await page.goto("/");
    await waitForSpots(page);

    await page.locator(
      "#filter-toggle"
    ).click();

    await page.locator(
      'input[name="filter-category"][value="official"] + span'
    ).click();

    await page.locator(
      'input[name="filter-category"][value="community"] + span'
    ).click();

    for (const value of [
      "shop",
      "spot",
      "lodging",
      "other"
    ]) {
      await page.locator(
        'input[name="filter-place"][value="' +
          value +
          '"] + span'
      ).click();
    }

    await page.locator(
      'input[name="filter-nagano-evidence"][value="confirmed"] + span'
    ).click();

    await page.locator(
      'input[name="filter-nagano-evidence"][value="caution"] + span'
    ).click();

    await expect(
      page.locator("#result-count")
    ).toHaveText(
      highFoodCount + "件表示"
    );

    await expect(
      page.locator(
        "#active-filter-list"
      )
    ).toContainText(
      "目的: 食べる"
    );

    await expect(
      page.locator(
        "#active-filter-list"
      )
    ).toContainText(
      "確度: △ 推定・高確度"
    );

    const sharedUrl =
      await page.evaluate(
        () =>
          window.getCurrentFiltersShareUrl()
      );

    expect(sharedUrl).toContain(
      "cat=nagano"
    );
    expect(sharedUrl).toContain(
      "type=food"
    );
    expect(sharedUrl).toContain(
      "evidence=high"
    );
    expect(sharedUrl).not.toContain(
      "nagano="
    );

    await page.goto(
      "/?cat=nagano&type=food&evidence=inferred"
    );
    await waitForSpots(page);

    await expect(
      page.locator("#result-count")
    ).toHaveText(
      inferredFoodCount + "件表示"
    );

    await expect(
      page.locator(
        'input[name="filter-nagano-evidence"][value="high"]'
      )
    ).toBeChecked();

    await expect(
      page.locator(
        'input[name="filter-nagano-evidence"][value="caution"]'
      )
    ).toBeChecked();

    await page.goto(
      "/?cat=nagano&nagano=introduced"
    );
    await waitForSpots(page);

    await expect(
      page.locator("#result-count")
    ).toHaveText("1件表示");
  }
);


test(
  "ファン発の聖地を独立して絞り込み、掲載理由を確認できる",
  async ({ page }) => {
    await page.goto(
      "/?cat=community"
    );
    await waitForSpots(page);

    await expect(
      page.locator("#result-count")
    ).toHaveText("2件表示");

    await expect(
      page.locator(
        'input[name="filter-category"][value="community"]'
      )
    ).toBeChecked();
    await expect(
      page.locator(
        'input[name="filter-category"][value="official"]'
      )
    ).not.toBeChecked();
    await expect(
      page.locator(
        'input[name="filter-category"][value="nagano"]'
      )
    ).not.toBeChecked();

    await expect(
      page.locator(
        '.spot-marker[data-spot-id="community-wakaichi-sendai"]'
      )
    ).toBeVisible();
    await expect(
      page.locator(
        '.spot-marker[data-spot-id="community-chii-river-kakegawa"]'
      )
    ).toBeVisible();

    await page.goto(
      "/?spot=community-wakaichi-sendai"
    );
    await waitForSpots(page);

    await expect(
      page.locator("#spot-detail-panel")
    ).toContainText(
      "らーめん中華 わかいち"
    );
    await expect(
      page.locator(".tag-community")
    ).toHaveText("ファン発の聖地");
    await expect(
      page.locator(".spot-community-card")
    ).toContainText(
      "公式コラボやナガノ先生との直接の関係は確認されていません"
    );
    await expect(
      page.locator(
        '.spot-community-card a[href="https://sendaiminami-tusin.com/wakaichi240706/"]'
      )
    ).toHaveText("掲載根拠を見る ↗");
  }
);


test(
  "過去イベントを初期非表示にし、絞り込み時だけ遅延読込する",
  async ({ page }) => {
    let archiveRequestCount = 0;

    page.on(
      "request",
      request => {
        if (
          request.url().includes(
            "official-events-archive.json"
          )
        ) {
          archiveRequestCount++;
        }
      }
    );

    await page.goto("/");

    const initialCount =
      await waitForSpots(page);

    expect(archiveRequestCount).toBe(0);

    const archiveSpots =
      JSON.parse(
        await readFile(
          resolve(
            projectDirectory,
            "data/official-events-archive.json"
          ),
          "utf8"
        )
      );

    const currentSpots =
      (
        await Promise.all(
          [
            "official-spots.json",
            "nagano-spots.json",
            "community-spots.json"
          ].map(
            async fileName =>
              JSON.parse(
                await readFile(
                  resolve(
                    projectDirectory,
                    "data",
                    fileName
                  ),
                  "utf8"
                )
              )
          )
        )
      ).flat();

    const todayInJapan =
      new Intl.DateTimeFormat(
        "en-CA",
        {
          timeZone: "Asia/Tokyo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }
      ).format(TEST_NOW);

    const currentEndedCount =
      currentSpots.filter(
        spot =>
          spot.periodType === "limited" &&
          spot.endDate &&
          todayInJapan > spot.endDate
      ).length;

    const archiveEndedCount =
      archiveSpots.filter(
        spot =>
          spot.periodType === "limited" &&
          spot.endDate &&
          todayInJapan > spot.endDate
      ).length;

    const cancelledSpot =
      archiveSpots.find(
        spot =>
          spot.eventStatus ===
          "cancelled"
      );

    expect(cancelledSpot).toBeTruthy();

    await page.locator(
      "#filter-toggle"
    ).click();

    const endedFilter =
      page.locator(
        "#filter-ended"
      );

    await expect(
      endedFilter
    ).not.toBeChecked();

    await page.locator(
      ".filter-chip-archive span"
    ).click();

    await expect(
      page.locator(
        "#result-count"
      )
    ).toHaveText(
      initialCount +
      currentEndedCount +
      archiveEndedCount +
      "件表示"
    );

    expect(archiveRequestCount).toBe(1);

    await expect(
      page.locator(
        "#active-filter-list"
      )
    ).toContainText(
      "過去イベント（終了・中止）を含む"
    );

    const sharedUrl =
      await page.evaluate(
        () =>
          window.getCurrentFiltersShareUrl()
      );

    expect(sharedUrl).toContain(
      "past=1"
    );

    const yearFilter =
      page.locator(
        "#filter-event-year"
      );

    await expect(yearFilter).toBeEnabled();
    await yearFilter.selectOption("2021");

    const archive2021Count =
      archiveSpots.filter(
        spot =>
          spot.startDate.startsWith(
            "2021-"
          )
      ).length;

    await expect(
      page.locator("#result-count")
    ).toHaveText(
      archive2021Count + "件表示"
    );

    await expect(
      page.locator(
        "#active-filter-list"
      )
    ).toContainText("開催年: 2021年");

    const sharedYearUrl =
      await page.evaluate(
        () =>
          window.getCurrentFiltersShareUrl()
      );

    expect(sharedYearUrl).toContain(
      "past=1"
    );
    expect(sharedYearUrl).toContain(
      "year=2021"
    );

    await yearFilter.selectOption("");

    await page.locator(
      "#filter-close"
    ).click();

    await page.locator(
      "#spot-search"
    ).fill("おばけの森");

    await expect(
      page.locator(
        "#result-count"
      )
    ).toHaveText("1件表示");

    await page.locator(
      ".search-suggestion"
    ).first().click();

    await expect(
      page.locator(
        "#spot-detail-title"
      )
    ).toHaveText(
      "お台場ファンライジング ちいかわ おばけの森"
    );

    await expect(
      page.locator(
        ".spot-timing-badge.timing-ended"
      )
    ).toContainText("終了済み");

    await page.goto(
      "/?spot=collab-odaiba-obake-forest"
    );

    await waitForSpots(page);

    await expect(
      page.locator(
        "#filter-ended"
      )
    ).toBeChecked();

    await expect(
      page.locator(
        "#spot-detail-title"
      )
    ).toHaveText(
      "お台場ファンライジング ちいかわ おばけの森"
    );

    await page.goto(
      "/?spot=" +
      encodeURIComponent(
        cancelledSpot.id
      )
    );

    await waitForSpots(page);

    await expect(
      page.locator(
        "#spot-detail-title"
      )
    ).toHaveText(
      cancelledSpot.name
    );

    await expect(
      page.locator(
        ".spot-timing-badge.timing-cancelled"
      )
    ).toContainText("開催中止");

    await expect(
      page.locator(
        ".spot-cancelled-notice"
      )
    ).toContainText(
      "実際には開催されませんでした"
    );

    await expect(
      page.locator(
        ".spot-period.period-cancelled"
      )
    ).toContainText("開催中止");

    // The real station shares coordinates with multiple histories. Its
    // cancelled record must keep that status in the chooser as well as
    // on an individual pin when the active search narrows it down.
    const point = cancelledSpot.lat.toFixed(6) + "," + cancelledSpot.lng.toFixed(6);
    const groupMarker = page.locator(`.spot-group-marker[data-spot-group="${point}"]`);
    await groupMarker.click();
    const cancelledOption = page.locator(`.spot-group-option[data-spot-id="${cancelledSpot.id}"]`);
    await expect(cancelledOption.locator(".spot-group-status.is-cancelled")).toContainText("開催中止");
    await cancelledOption.click();
    await expect(page.locator("#spot-detail-title")).toHaveText(cancelledSpot.name);
    await page.locator("#spot-search").fill(cancelledSpot.name);

    await expect(
      page.locator(
        '[data-spot-id="' +
        cancelledSpot.id +
        '"] .spot-pin-cancelled'
      )
    ).toBeVisible();

    await expect(
      page.locator(
        '.spot-name-label[data-spot-id="' +
        cancelledSpot.id +
        '"]'
      )
    ).toContainText("開催中止");
  }
);


test(
  "各ダイアログのフォーカスを保ち、保存データを専用パネルで操作する",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    const toggle =
      page.locator(
        "#filter-toggle"
      );

    const panel =
      page.locator(
        "#filter-panel"
      );

    await toggle.click();

    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute(
      "aria-modal",
      "true"
    );
    await expect(
      page.locator(
        "#filter-close"
      )
    ).toBeFocused();

    await page.keyboard.press(
      "Shift+Tab"
    );

    expect(
      await panel.evaluate(
        element =>
          element.contains(
            document.activeElement
          )
      )
    ).toBe(true);

    await page.keyboard.press(
      "Escape"
    );

    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();

    const savedToggle =
      page.locator(
        "#saved-data-toggle"
      );

    const savedPanel =
      page.locator(
        "#saved-data-panel"
      );

    await page.locator('#map-extra-tools > summary').click();
    await savedToggle.click();

    await expect(savedPanel).toBeVisible();
    await expect(savedPanel).toHaveAttribute(
      "aria-modal",
      "true"
    );
    await expect(
      page.locator(
        "#saved-data-close"
      )
    ).toBeFocused();

    await expect(
      page.locator(
        "#saved-data-export"
      )
    ).toBeVisible();

    await expect(
      page.locator(
        "#saved-data-import"
      )
    ).toBeVisible();

    await page.locator(
      "#saved-data-file"
    ).setInputFiles({
      name:
        "chiikatsu-map-saved-test.json",
      mimeType:
        "application/json",
      buffer:
        Buffer.from(
          JSON.stringify({
            format:
              "chiikatsu-map-saved-spots",
            version:
              1,
            exportedAt:
              "2026-08-26T00:00:00.000Z",
            favorites: [
              "chiikawaland-osaka-umeda"
            ],
            visited: [
              "nagano-takao-mountain"
            ],
            visitDetails: {
              "nagano-takao-mountain": {
                visitedAt:
                  "2026-08-20",
                note:
                  "端末側メモ"
              }
            }
          })
        )
    });

    await expect(
      page.locator(
        "#saved-data-import-preview"
      )
    ).toBeVisible();

    await expect(
      page.locator(
        "#saved-data-import-summary"
      )
    ).toContainText("行きたい: +1件");

    expect(
      await page.evaluate(
        () =>
          localStorage.getItem(
            "chiikawa-map-favorites-v1"
          )
      )
    ).toBeNull();

    await page.locator(
      "#saved-data-import-confirm"
    ).click();

    await expect(
      page.locator(
        "#app-status-message"
      )
    ).toContainText(
      "保存データを追加統合しました"
    );

    const savedValues =
      await page.evaluate(
        () => ({
          favorites:
            JSON.parse(
              localStorage.getItem(
                "chiikawa-map-favorites-v1"
              )
            ),
          visited:
            JSON.parse(
              localStorage.getItem(
                "chiikawa-map-visited-v1"
              )
            )
        })
      );

    expect(
      savedValues.favorites
    ).toContain(
      "chiikawaland-osaka-umeda"
    );

    expect(
      savedValues.visited
    ).toContain(
      "nagano-takao-mountain"
    );

    await page.locator(
      "#saved-data-file"
    ).setInputFiles({
      name:
        "chiikatsu-map-conflict.json",
      mimeType:
        "application/json",
      buffer:
        Buffer.from(
          JSON.stringify({
            format:
              "chiikatsu-map-saved-spots",
            version: 1,
            exportedAt:
              "2026-08-27T00:00:00.000Z",
            favorites: [],
            visited: [],
            visitDetails: {
              "nagano-takao-mountain": {
                visitedAt:
                  "2026-08-21",
                note:
                  "取込側メモ"
              }
            }
          })
        )
    });

    await expect(
      page.locator(
        "#saved-data-import-conflict"
      )
    ).toContainText(
      "1件の訪問記録に内容の違い"
    );

    await page.locator(
      "#saved-data-import-cancel"
    ).click();

    await expect(
      page.locator(
        "#saved-data-import-preview"
      )
    ).toBeHidden();

    const storedVisitDetail =
      await page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem(
              "chiikawa-map-visit-details-v1"
            )
          )[
            "nagano-takao-mountain"
          ]
      );

    expect(storedVisitDetail).toEqual({
      visitedAt: "2026-08-20",
      note: "端末側メモ"
    });

    const downloadPromise =
      page.waitForEvent(
        "download"
      );

    await page.locator(
      "#saved-data-export"
    ).click();

    const download =
      await downloadPromise;

    expect(
      download.suggestedFilename()
    ).toMatch(
      /^chiikatsu-map-saved-\d{4}-\d{2}-\d{2}\.json$/
    );

    await page.keyboard.press(
      "Escape"
    );

    await expect(savedPanel).toBeHidden();
    await expect(savedToggle).toBeFocused();
  }
);


test(
  "訪問日・メモを保存し、再読込とJSON書き出しで維持する",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    const search =
      page.locator(
        "#spot-search"
      );

    await search.fill(
      "ちいかわらんど 大阪梅田店"
    );

    await page.locator(
      ".search-suggestion"
    ).filter({
      hasText:
        "ちいかわらんど 大阪梅田店"
    }).first().click();

    await page.locator(
      ".spot-visited-button"
    ).click();

    const visitCard =
      page.locator(
        ".spot-visit-card"
      );

    await expect(
      visitCard
    ).toBeVisible();

    await visitCard.locator(
      ".spot-visit-date"
    ).fill("2026-08-24");

    await visitCard.locator(
      ".spot-visit-note"
    ).fill(
      "限定グッズを購入。次回は午前中に行く。"
    );

    await visitCard.locator(
      ".spot-visit-save"
    ).click();

    await expect(
      visitCard.locator(
        ".spot-visit-status"
      )
    ).toHaveText(
      "この端末に保存しました。"
    );

    const storedDetails =
      await page.evaluate(
        () => JSON.parse(
          localStorage.getItem(
            "chiikawa-map-visit-details-v1"
          )
        )
      );

    expect(
      storedDetails[
        "chiikawaland-osaka-umeda"
      ]
    ).toEqual({
      visitedAt:
        "2026-08-24",
      note:
        "限定グッズを購入。次回は午前中に行く。"
    });

    await page.locator('#map-extra-tools > summary').click();
    await page.locator(
      "#saved-data-toggle"
    ).click();

    await page.locator(
      "#saved-data-file"
    ).setInputFiles({
      name:
        "chiikatsu-map-saved-visit-details.json",
      mimeType:
        "application/json",
      buffer:
        Buffer.from(
          JSON.stringify({
            format:
              "chiikatsu-map-saved-spots",
            version:
              1,
            exportedAt:
              "2026-08-26T00:00:00.000Z",
            favorites: [],
            plan: [
              "nagano-takao-mountain"
            ],
            visited: [
              "nagano-takao-mountain"
            ],
            visitDetails: {
              "chiikawaland-osaka-umeda": {
                visitedAt:
                  "2026-08-20",
                note:
                  "インポート側の記録"
              },
              "nagano-takao-mountain": {
                visitedAt:
                  "2026-08-25",
                note:
                  "高尾山の記録"
              }
            }
          })
        )
    });

    await expect(
      page.locator(
        "#saved-data-import-conflict"
      )
    ).toContainText(
      "1件の訪問記録に内容の違い"
    );

    await page.locator(
      "#saved-data-import-confirm"
    ).click();

    const mergedDetails =
      await page.evaluate(
        () => JSON.parse(
          localStorage.getItem(
            "chiikawa-map-visit-details-v1"
          )
        )
      );

    expect(
      mergedDetails[
        "chiikawaland-osaka-umeda"
      ]
    ).toEqual({
      visitedAt:
        "2026-08-24",
      note:
        "限定グッズを購入。次回は午前中に行く。"
    });

    expect(
      mergedDetails[
        "nagano-takao-mountain"
      ]
    ).toEqual({
      visitedAt:
        "2026-08-25",
      note:
        "高尾山の記録"
    });

    const mergedPlan =
      await page.evaluate(
        () => JSON.parse(
          localStorage.getItem(
            "chiikawa-map-plan-v1"
          ) || "[]"
        )
      );

    expect(mergedPlan).toEqual([
      "nagano-takao-mountain"
    ]);

    await page.keyboard.press(
      "Escape"
    );

    await page.reload();
    await waitForSpots(page);
    await search.fill(
      "ちいかわらんど 大阪梅田店"
    );

    await page.locator(
      ".search-suggestion"
    ).filter({
      hasText:
        "ちいかわらんど 大阪梅田店"
    }).first().click();

    await expect(
      page.locator(
        ".spot-visit-date"
      )
    ).toHaveValue(
      "2026-08-24"
    );

    await expect(
      page.locator(
        ".spot-visit-note"
      )
    ).toHaveValue(
      "限定グッズを購入。次回は午前中に行く。"
    );

    await page.locator('#map-extra-tools > summary').click();
    await page.locator(
      "#saved-data-toggle"
    ).click();

    const downloadPromise =
      page.waitForEvent(
        "download"
      );

    await page.locator(
      "#saved-data-export"
    ).click();

    const download =
      await downloadPromise;

    const exportedData =
      JSON.parse(
        await readFile(
          await download.path(),
          "utf8"
        )
      );

    expect(
      exportedData.visitDetails[
        "chiikawaland-osaka-umeda"
      ]
    ).toEqual({
      visitedAt:
        "2026-08-24",
      note:
        "限定グッズを購入。次回は午前中に行く。"
    });

    expect(exportedData.plan).toEqual([
      "nagano-takao-mountain"
    ]);
  }
);


test(
  "詳細に近隣5件を表示し、絞り込み中でも別スポットを開ける",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    await page.locator(
      "#spot-search"
    ).fill(
      "ちいかわらんど 大阪梅田店"
    );

    await page.locator(
      ".search-suggestion"
    ).filter({
      hasText:
        "ちいかわらんど 大阪梅田店"
    }).first().click();

    const nearbyButtons =
      page.locator(
        ".spot-nearby-button"
      );

    await expect(
      nearbyButtons
    ).toHaveCount(5);

    const currentSpots = (await Promise.all(
      ["official-spots", "nagano-spots", "community-spots"].map(async name =>
        JSON.parse(await readFile(resolve(projectDirectory, "data", `${name}.json`), "utf8"))
      )
    )).flat();
    const anchor = currentSpots.find(spot => spot.id === "chiikawaland-osaka-umeda");
    expect(anchor).toBeTruthy();
    // 同施設の新規掲載も含め、各実データの距離に合った表示を検証する。
    for (const button of await nearbyButtons.all()) {
      const id = await button.getAttribute("data-spot-id");
      const nearby = currentSpots.find(spot => spot.id === id);
      expect(nearby).toBeTruthy();
      const distance = locationUtils.getDistanceMeters(anchor, nearby);
      const expected = distance < 1
        ? "同じ地点"
        : locationUtils.formatDistance(distance) + "（直線距離）";
      await expect(button.locator(".spot-nearby-meta")).toContainText(expected);
    }

    const nearbyName =
      await nearbyButtons.first()
        .locator(
          ".spot-nearby-name"
        ).textContent();

    await nearbyButtons.first()
      .click();

    await expect(
      page.locator(
        "#spot-detail-title"
      )
    ).toHaveText(
      nearbyName
    );
  }
);


async function includeArchivedSpotsForLayout(page, ids, groupIds, insertBefore = {}) {
  const [officialSpots, archivedSpots] = await Promise.all(
    ["official-spots.json", "official-events-archive.json"].map(async name =>
      JSON.parse(await readFile(resolve(projectDirectory, "data", name), "utf8"))
    )
  );
  const selected = ids.map(id => {
    const spot = archivedSpots.find(item => item.id === id);
    if (!spot) throw new Error(`過去データにスポットがありません: ${id}`);
    return spot;
  });

  // Freeze the membership at the tested coordinates; newly published events are
  // covered separately by the unmocked group-marker tests.
  const members = new Set(groupIds);
  const pointKey = spot => `${spot.lat.toFixed(6)},${spot.lng.toFixed(6)}`;
  const points = new Set([...officialSpots, ...selected]
    .filter(spot => members.has(spot.id)).map(pointKey));
  const layoutSpots = officialSpots.filter(
    spot => members.has(spot.id) || !points.has(pointKey(spot))
  );
  for (const spot of selected) {
    const anchorIndex = layoutSpots.findIndex(item => item.id === insertBefore[spot.id]);
    if (anchorIndex < 0) layoutSpots.push(spot);
    else layoutSpots.splice(anchorIndex, 0, spot);
  }

  await page.route("**/data/official-spots.json", async route => {
    await route.fulfill({
      body: JSON.stringify(layoutSpots),
      contentType: "application/json",
      status: 200
    });
  });
}


test(
  "同一座標の2〜6スポットを件数別パターンで外向きに配置する",
  async ({ page }) => {
    const scenarios = [
      {
        directions: [
          "left",
          "right"
        ],
        ids: [
          "mogumogu-otaru",
          "baby-castella-otaru"
        ],
        spot:
          "mogumogu-otaru"
      },
      {
        directions: [
          "top",
          "bottom",
          "right"
        ],
        ids: [
          "chiikawaland-solamachi",
          "collab-skytree-2026",
          "nagano-tokyo-skytree"
        ],
        spot:
          "chiikawaland-solamachi"
      },
      {
        directions: [
          "top",
          "left",
          "bottom",
          "right"
        ],
        ids: [
          "chiikawaland-shinsaibashi",
          "ramen-buta-shinsaibashi",
          "nagano-market-shinsaibashi",
          "movie-cafe-shinsaibashi"
        ],
        spot:
          "chiikawaland-shinsaibashi"
      },
      {
        directions: [
          "top",
          "left",
          "left",
          "bottom",
          "right"
        ],
        ids: [
          "chiikawaland-ikebukuro",
          "chiikawa-restaurant-ikebukuro",
          "ramen-buta-ikebukuro",
          "pocket-popup-ikebukuro",
          "popup-2026-09-18-jr-ikebukuro"
        ],
        spot:
          "chiikawaland-ikebukuro"
      },
      {
        directions: [
          "top",
          "left",
          "left",
          "left",
          "bottom",
          "right"
        ],
        ids: [
          "chiikawaland-nagoya",
          "magical-nagoya",
          "ramen-buta-nagoya",
          "chiikawa-yaki-nagoya",
          "movie-cafe-nagoya",
          "nagano-market-popup-2026-09-04-nagoya-p"
        ],
        spot:
          "chiikawaland-nagoya"
      }
    ];

    await includeArchivedSpotsForLayout(page, [
      "collab-skytree-2026",
      "pocket-popup-ikebukuro",
      "nagano-market-popup-2026-09-04-nagoya-p",
      "movie-cafe-shinsaibashi",
      "popup-2026-09-18-jr-ikebukuro",
      "ramen-buta-nagoya",
      "movie-cafe-nagoya"
    ], scenarios.flatMap(({ ids }) => ids), {
      "collab-skytree-2026": "collab-tokyo-metro-escape",
      "ramen-buta-nagoya": "chiikawa-yaki-nagoya",
      "movie-cafe-nagoya": "nagano-market-popup-2026-09-04-nagoya-p"
    });

    for (
      const scenario of
      scenarios
    ) {
      await page.goto(
        "/?spot=" +
        scenario.spot
      );

      await waitForSpots(page);

      await page.waitForTimeout(300);

      const audit =
        await getDuplicateLayoutAudit(
          page,
          scenario.ids
        );

      expect(
        audit.directions
      ).toEqual(
        scenario.directions
      );

      expect(
        audit.outward
      ).toBe(true);

      expect(
        audit.labelOverlaps
      ).toEqual([]);

      expect(
        audit.lineCrossings
      ).toEqual([]);
    }

  }
);


test(
  "同一座標の6スポットを展開し、ピンと名称ラベルを分散する",
  async ({ page }) => {
    const duplicateSpots = [
      {
        id:
          "chiikawaland-nagoya",
        name:
          "ちいかわらんど 名古屋パルコ店"
      },
      {
        id:
          "magical-nagoya",
        name:
          "まじかるちいかわストア 名古屋パルコ店"
      },
      {
        id:
          "ramen-buta-nagoya",
        name:
          "ちいかわラーメン 豚 名古屋PARCO"
      },
      {
        id:
          "chiikawa-yaki-nagoya",
        name:
          "ちいかわ焼き 名古屋PARCO店"
      },
      {
        id:
          "movie-cafe-nagoya",
        name:
          "映画ちいかわ 人魚の島のひみつ Collaboration CAFE 名古屋"
      },
      {
        id:
          "nagano-market-popup-2026-09-04-nagoya-p",
        name:
          "ナガノマーケット POP UP SHOP 名古屋PARCO"
      }
    ];

    const duplicateIds =
      duplicateSpots.map(
        spot => spot.id
      );

    await includeArchivedSpotsForLayout(page, [
      "nagano-market-popup-2026-09-04-nagoya-p",
      "ramen-buta-nagoya",
      "movie-cafe-nagoya"
    ], duplicateIds, {
      "ramen-buta-nagoya": "chiikawa-yaki-nagoya",
      "movie-cafe-nagoya": "nagano-market-popup-2026-09-04-nagoya-p"
    });
    await page.goto(
      "/?spot=chiikawaland-nagoya"
    );

    await waitForSpots(page);

    await expect(
      page.locator(
        "#spot-detail-panel"
      )
    ).toBeVisible();

    await page.waitForTimeout(700);

    const markerPositions = [];

    for (
      const spotId of
      duplicateIds
    ) {
      const marker =
        page.locator(
          '.spot-marker[data-spot-id="' +
          spotId +
          '"]'
        );

      await expect(marker).toBeVisible();

      const box =
        await marker.boundingBox();

      markerPositions.push(
        Math.round(box.x) +
        "," +
        Math.round(box.y)
      );
    }

    expect(
      new Set(
        markerPositions
      ).size
    ).toBe(
      duplicateIds.length
    );

    for (
      const spot of
      duplicateSpots
    ) {
      const marker =
        page.locator(
          '.spot-marker[data-spot-id="' +
          spot.id +
          '"]'
        );

      const label =
        page.locator(
          '.spot-name-label-duplicate[data-spot-id="' +
          spot.id +
          '"]'
        );

      await label.click();

      await expect(
        page.locator(
          "#spot-detail-title"
        )
      ).toHaveText(
        spot.name
      );

      await marker.click();

      await expect(
        page.locator(
          "#spot-detail-title"
        )
      ).toHaveText(
        spot.name
      );
    }

    const labels =
      await page.locator(
        ".spot-name-label-duplicate"
      ).evaluateAll(
        elements =>
          elements
            .filter(
              element =>
                element.getClientRects().length >
                0
            )
            .map(
              element => {
                const rect =
                  element.getBoundingClientRect();

                return {
                  className:
                    element.className,
                  left:
                    rect.left,
                  right:
                    rect.right,
                  top:
                    rect.top,
                  bottom:
                    rect.bottom
                };
              }
            )
      );

    expect(labels).toHaveLength(
      duplicateIds.length
    );

    expect(
      labels.some(
        label =>
          label.className.includes(
            "spot-name-label-right"
          )
      )
    ).toBe(true);

    expect(
      labels.some(
        label =>
          label.className.includes(
            "spot-name-label-left"
          )
      )
    ).toBe(true);

    expect(
      labels.some(
        label =>
          label.className.includes(
            "spot-name-label-top"
          )
      )
    ).toBe(true);

    expect(
      labels.some(
        label =>
          label.className.includes(
            "spot-name-label-bottom"
          )
      )
    ).toBe(true);

    for (
      let firstIndex = 0;
      firstIndex < labels.length;
      firstIndex++
    ) {
      for (
        let secondIndex =
          firstIndex + 1;
        secondIndex < labels.length;
        secondIndex++
      ) {
        const first =
          labels[firstIndex];

        const second =
          labels[secondIndex];

        const overlapWidth =
          Math.max(
            0,
            Math.min(
              first.right,
              second.right
            ) -
            Math.max(
              first.left,
              second.left
            )
          );

        const overlapHeight =
          Math.max(
            0,
            Math.min(
              first.bottom,
              second.bottom
            ) -
            Math.max(
              first.top,
              second.top
            )
          );

        expect(
          overlapWidth *
          overlapHeight
        ).toBe(0);
      }
    }
  }
);


for (const location of [
  { name: "名古屋PARCO", anchorId: "chiikawaland-nagoya" },
  { name: "池袋", anchorId: "chiikawaland-ikebukuro" }
]) {
  test(
    `${location.name}の現在掲載全件を同地点ピンから正しい詳細に開ける`,
    async ({ page }) => {
      const officialSpots = JSON.parse(await readFile(
        resolve(projectDirectory, "data", "official-spots.json"), "utf8"
      ));
      const anchor = officialSpots.find(spot => spot.id === location.anchorId);
      expect(anchor).toBeTruthy();
      const currentGroup = officialSpots.filter(
        spot => spot.lat === anchor.lat && spot.lng === anchor.lng
      );
      expect(currentGroup.length).toBeGreaterThan(1);

      // 公開データをそのまま読み、過去イベントの追加や現行件数の削減をしない。
      await page.goto("/?spot=" + anchor.id);
      await waitForSpots(page);
      await page.waitForTimeout(700);

      if (currentGroup.length > 6) {
        const key = anchor.lat.toFixed(6) + "," + anchor.lng.toFixed(6);
        const marker = page.locator(`.spot-group-marker[data-spot-group="${key}"]`);
        const options = page.locator(".spot-group-option");
        await expect(marker).toHaveText(String(currentGroup.length));
        await page.locator("#detail-close").click();
        await marker.click();
        await expect(options).toHaveCount(currentGroup.length);
        expect(await options.evaluateAll(buttons => buttons.map(button => button.dataset.spotId).sort()))
          .toEqual(currentGroup.map(spot => spot.id).sort());
        await page.keyboard.press("Escape");
        for (const spot of currentGroup) {
          await marker.click();
          await page.locator(`.spot-group-option[data-spot-id="${spot.id}"]`).click();
          await expect(page.locator("#spot-detail-title")).toHaveText(spot.name);
          await page.locator("#detail-close").click();
        }
        return;
      }

      const audit = await getDuplicateLayoutAudit(
        page, currentGroup.map(spot => spot.id)
      );
      expect(audit.outward).toBe(true);
      expect(audit.labelOverlaps).toEqual([]);
      expect(audit.lineCrossings).toEqual([]);

      for (const spot of currentGroup) {
        await page.locator(
          `.spot-name-label-duplicate[data-spot-id="${spot.id}"]`
        ).click();
        await expect(page.locator("#spot-detail-title")).toHaveText(spot.name);
        await page.locator(`.spot-marker[data-spot-id="${spot.id}"]`).click();
        await expect(page.locator("#spot-detail-title")).toHaveText(spot.name);
      }
    }
  );

}


const NAGOYA_LAND = "chiikawaland-nagoya";
const NAGOYA_BAKERY = "chiikawa-bakery-popup-2026-12-11-nagoya-parco";
const NAGOYA_POCKET_5 = "chiikawa-pocket-5-nagoya-parco";
const NAGOYA_ARCHIVE = "pocket-popup-nagoya";
const NAGOYA_POINT = '.spot-group-marker[data-spot-group="35.163600,136.907400"]';
// Test after the Pocket pop-up ends and before the Bakery pop-up opens.
const NAGOYA_TODAY = new Date("2026-11-30T03:00:00Z");

async function realNagoyaSpots() {
  const sources = ["official-spots", "nagano-spots", "community-spots", "official-events-archive"];
  return (await Promise.all(sources.map(async file =>
    JSON.parse(await readFile(resolve(projectDirectory, "data", file + ".json"), "utf8"))
  ))).flat().filter(spot => spot.lat === 35.1636 && spot.lng === 136.9074);
}

test("名古屋PARCOの履歴付き共有URLから実データ全件を正しい詳細に開ける", async ({ page }) => {
  await page.clock.setFixedTime(NAGOYA_TODAY);
  test.setTimeout(70000);
  const expected = await realNagoyaSpots();
  const bakery = expected.find(spot => spot.id === NAGOYA_BAKERY);
  const archived = expected.find(spot => spot.id === NAGOYA_ARCHIVE);
  expect(bakery).toBeTruthy();
  expect(archived).toBeTruthy();
  expect(expected.some(spot => spot.id === NAGOYA_POCKET_5)).toBe(true);
  expect(expected.length).toBeGreaterThan(6);
  await page.goto("/?spot=" + NAGOYA_LAND + "&past=1");

  const marker = page.locator(NAGOYA_POINT);
  const options = page.locator(".spot-group-option");
  const detail = page.locator("#spot-detail-panel");
  await expect(detail.locator("#spot-detail-title")).toHaveText(
    expected.find(spot => spot.id === NAGOYA_LAND).name
  );
  await expect(page.locator("#filter-ended")).toBeChecked();
  await expect(marker).toHaveText(String(expected.length));
  await page.locator("#detail-close").click();

  await marker.focus();
  await marker.press("Enter");
  await expect(marker).toHaveAttribute("aria-expanded", "true");
  await expect(options.first()).toBeFocused();
  await expect(options).toHaveCount(expected.length);
  expect(await options.evaluateAll(buttons => buttons.map(button => button.dataset.spotId).sort()))
    .toEqual(expected.map(spot => spot.id).sort());
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(marker).toBeFocused();

  for (const spot of expected) {
    await marker.click();
    const exact = page.locator(`.spot-group-option[data-spot-id="${spot.id}"]`);
    await expect(exact).toContainText(spot.name);
    if (spot.id === NAGOYA_ARCHIVE) await expect(exact).toContainText("履歴");
    if ([NAGOYA_BAKERY, NAGOYA_POCKET_5].includes(spot.id)) await expect(exact).toContainText("開催前");
    await exact.click();
    await expect(detail.locator("#spot-detail-title")).toHaveText(spot.name);
    if (spot.address) await expect(detail.locator(".spot-address")).toContainText(spot.address);
    await expect(marker).toHaveAttribute("aria-expanded", "false");
    await page.locator("#detail-close").click();
    await expect(marker).toBeFocused();
  }

  // An archive deep link without past=1 still fetches the archive and opens the exact spot.
  await page.goto("/?spot=" + NAGOYA_ARCHIVE);
  await expect(detail.locator("#spot-detail-title")).toHaveText(archived.name);
  await expect(page.locator("#filter-ended")).toBeChecked();
  await expect(marker).toHaveText(String(expected.length));
});

test.describe("スマホの同地点ピン", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("履歴を後から読み込み、入切とタップで開催前・履歴の詳細を開ける", async ({ page }) => {
    await page.clock.setFixedTime(NAGOYA_TODAY);
    const expected = await realNagoyaSpots();
    await page.goto("/?spot=" + NAGOYA_LAND);
    const detail = page.locator("#spot-detail-panel");
    await expect(detail).toBeVisible();
    const publishedArchive = JSON.parse(await readFile(
      resolve(projectDirectory, "data", "official-events-archive.json"), "utf8"
    ));
    const archivedIds = new Set(publishedArchive.map(spot => spot.id));
    const current = expected.filter(spot => !archivedIds.has(spot.id));
    const anchorPin = page.locator('.spot-marker[data-spot-id="' + NAGOYA_LAND + '"]');
    await page.locator("#detail-close").tap();
    const toggle = page.locator("#filter-toggle");
    const ended = page.locator("#filter-ended");
    const marker = page.locator(NAGOYA_POINT);

    async function expectCurrentOnly() {
      if (current.length > 6) {
        await expect(marker).toHaveText(String(current.length));
        await marker.tap();
        const options = page.locator(".spot-group-option");
        await expect(options).toHaveCount(current.length);
        expect(await options.evaluateAll(buttons => buttons.map(button => button.dataset.spotId).sort()))
          .toEqual(current.map(spot => spot.id).sort());
        await page.locator(`.spot-group-option[data-spot-id="${NAGOYA_LAND}"]`).tap();
        await expect(detail.locator("#spot-detail-title")).toHaveText(current.find(spot => spot.id === NAGOYA_LAND).name);
        await page.locator("#detail-close").tap();
      } else {
        await expect(marker).toHaveCount(0);
        await expect(anchorPin).toBeVisible();
      }
    }

    async function setPast(value) {
      await toggle.tap();
      await page.locator("label.filter-chip-archive > span").tap();
      await expect(ended).toBeChecked({ checked: value });
      await expect(ended).toBeEnabled();
      await page.locator("#filter-close").tap();
      if (value) await expect(marker).toHaveText(String(expected.length));
    }
    await expectCurrentOnly();
    await setPast(true);
    for (const id of [NAGOYA_BAKERY, NAGOYA_ARCHIVE]) {
      await marker.tap();
      const option = page.locator(`.spot-group-option[data-spot-id="${id}"]`);
      const rect = await option.boundingBox();
      expect(rect.height).toBeGreaterThanOrEqual(44);
      await option.tap();
      await expect(detail.locator("#spot-detail-title")).toHaveText(expected.find(spot => spot.id === id).name);
      await page.locator("#detail-close").tap();
    }
    await setPast(false);
    await expectCurrentOnly();
    await setPast(true);
    await expect(marker).toBeVisible();
  });
});

test(
  "スマートフォン幅で主要操作を44px以上に保つ",
  async ({ page }) => {
    await page.setViewportSize({
      width: 390,
      height: 844
    });

    await page.goto("/");
    await waitForSpots(page);

    const selectors = [
      "#spot-search",
      "#prefecture-filter",
      "#filter-toggle",
      "#location-button",
      "#map-view-button",
      "#list-view-button",
      "#favorite-filter-button",
      "#visited-filter-button",
      "#map-extra-tools > summary"
    ];

    for (
      const selector of
      selectors
    ) {
      await expectMinTouchTarget(
        page,
        selector
      );
    }

    await page.locator('#map-extra-tools > summary').click();
    await expectMinTouchTarget(page, '#saved-data-toggle');
    await page.locator('#map-extra-tools > summary').click();

    await page.locator(
      "#filter-toggle"
    ).click();

    await expectMinTouchTarget(
      page,
      ".filter-chip span"
    );

    await page.locator(
      "#filter-close"
    ).click();

    await page.locator(
      "#list-view-button"
    ).click();

    for (
      const selector of [
        ".spot-list-tool-button",
        ".spot-list-favorite-button",
        ".spot-list-visited-button",
        ".spot-list-share-button",
        ".spot-list-open-button"
      ]
    ) {
      await expectMinTouchTarget(
        page,
        selector
      );
    }

    const hasHorizontalOverflow =
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      );

    expect(
      hasHorizontalOverflow
    ).toBe(false);
  }
);


test(
  "地図と公式スポット一覧を相互に移動できる",
  async ({ page }) => {
    await page.addInitScript(
      () => {
        Object.defineProperty(
          navigator,
          "share",
          {
            configurable: true,
            value: async data => {
              window.__lastShareData =
                data;
            }
          }
        );
      }
    );

    await page.goto("/");
    await waitForSpots(page);

    await page.evaluate(
      () => {
        window.localStorage.setItem(
          "chiikawa-map-favorites-v1",
          JSON.stringify([
            "chiikawaland-osaka-umeda"
          ])
        );
      }
    );

    const officialNavLink =
      page.locator(
        '.site-nav-link[href="official.html"]'
      );

    await expect(
      officialNavLink
    ).toBeVisible();

    await officialNavLink.click();

    await expect(page).toHaveURL(
      /\/official\.html$/
    );

    const currentCount =
      await waitForOfficialCurrent(
        page
      );

    await expect(
      page.locator("#current-sort")
    ).toHaveValue("prefecture");

    await expect(
      page.locator(
        "#current-groups .official-spot-card"
      ).first()
    ).toContainText("北海道");

    await expect(
      page.locator(
        ".official-spot-card"
      )
    ).toHaveCount(currentCount);

    await page.locator(
      "#current-kind"
    ).selectOption(
      "permanent-shop"
    );

    await page.locator(
      "#current-brand"
    ).selectOption(
      "chiikawaland"
    );

    await page.locator(
      "#current-saved"
    ).selectOption("favorite");

    await expect(page).toHaveURL(
      /kind=permanent-shop.*brand=chiikawaland.*saved=favorite/
    );

    await expect(
      page.locator(
        "#current-result-summary"
      )
    ).toHaveText("1件を表示しています。");

    await expect(
      page.locator(
        "#current-groups .official-spot-card h4"
      )
    ).toContainText(
      "ちいかわらんど 大阪梅田店"
    );

    await expect(
      page.locator(
        "#current-filter-chips .catalog-filter-chip"
      )
    ).toHaveCount(3);

    await expect(
      page.locator(
        '#current-brand option[value="chiikawaland"]'
      )
    ).toHaveText(
      /^ちいかわらんど（1）$/
    );

    await page.reload();
    await waitForOfficialCurrent(page);

    await expect(
      page.locator(
        "#current-result-summary"
      )
    ).toHaveText("1件を表示しています。");

    await expect(
      page.locator(
        "#current-kind"
      )
    ).toHaveValue("permanent-shop");

    await page.locator(
      "#current-share-filters"
    ).click();

    const sharedFilterUrl =
      await page.evaluate(
        () =>
          window.__lastShareData?.url
      );

    expect(sharedFilterUrl).toContain(
      "kind=permanent-shop"
    );

    await page.locator(
      "#current-filter-reset"
    ).click();

    await expect(
      page.locator(
        ".official-spot-card"
      )
    ).toHaveCount(currentCount);

    await expect(
      page.locator(
        '#current-brand option[value="baby_castella"]'
      )
    ).toHaveText(
      /^ちいかわベビーカステラ（2）$/
    );

    await page.locator(
      "#current-brand"
    ).selectOption(
      "baby_castella"
    );

    await expect(
      page.locator(
        "#current-groups .official-spot-card h4"
      )
    ).toHaveText(
      [
        "ちいかわベビーカステラ 小樽店",
        "ちいかわベビーカステラ 京都錦店"
      ]
    );

    await page.locator(
      "#current-filter-reset"
    ).click();

    // The last current Chiikawa Baby venue ended on October 19.
    await expect(
      page.locator('#current-brand option[value="chiikawa_baby"]')
    ).toHaveCount(0);

    await expect(
      page.locator("#current-groups .official-spot-card h4").filter({
        hasText: "Chiikawa Baby"
      })
    ).toHaveCount(0);

    const babyArchiveResponse = await page.request.get(
      "/data/official-events-archive.json"
    );
    expect(babyArchiveResponse.ok()).toBe(true);
    const babyArchive = await babyArchiveResponse.json();
    expect(babyArchive).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: "chiikawa-baby-2026-10-02-aomori-elm",
        brand: "chiikawa_baby",
        endDate: "2026-10-19",
        eventStatus: "held"
      })
    ]));

    await page.locator(
      "#current-filter-reset"
    ).click();

    const osakaCard =
      page.locator(
        ".official-spot-card"
      ).filter({
        hasText:
          "ちいかわらんど 大阪梅田店"
      });

    const favoriteButton =
      osakaCard.locator(
        '[data-save-type="favorite"]'
      );

    await expect(
      favoriteButton
    ).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await favoriteButton.click();

    await expect(
      favoriteButton
    ).toHaveAttribute(
      "aria-pressed",
      "false"
    );

    await favoriteButton.click();

    await expect(
      favoriteButton
    ).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    const visitedButton =
      osakaCard.locator(
        '[data-save-type="visited"]'
      );

    await visitedButton.click();

    await expect(
      visitedButton
    ).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    const savedIds =
      await page.evaluate(
        () => ({
          favorites:
            JSON.parse(
              window.localStorage.getItem(
                "chiikawa-map-favorites-v1"
              )
            ),
          visited:
            JSON.parse(
              window.localStorage.getItem(
                "chiikawa-map-visited-v1"
              )
            )
        })
      );

    expect(savedIds.favorites).toContain(
      "chiikawaland-osaka-umeda"
    );
    expect(savedIds.visited).toContain(
      "chiikawaland-osaka-umeda"
    );

    await osakaCard.locator(
      ".spot-card-action-share"
    ).click();

    const sharedSpotUrl =
      await page.evaluate(
        () =>
          window.__lastShareData?.url
      );

    expect(sharedSpotUrl).toContain(
      "/spot/chiikawaland-osaka-umeda/"
    );

    await expect(
      page.locator(
        ".spot-card-action-map"
      ).first()
    ).toHaveAttribute(
      "href",
      /^\.\/\?spot=/
    );

    await page.locator(
      '.site-nav-link[href="./"]'
    ).click();

    await expect(page).toHaveURL(
      /\/$/
    );

    await waitForSpots(page);
  }
);


test(
  "公式一覧のタブURL・過去データ遅延読込・絞り込みを利用できる",
  async ({ page }) => {
    let archiveRequestCount = 0;

    const archiveSpots =
      JSON.parse(
        await readFile(
          resolve(
            projectDirectory,
            "data/official-events-archive.json"
          ),
          "utf8"
        )
      );

    const babyArchiveCount =
      archiveSpots.filter(
        spot =>
          spot.brand ===
          "chiikawa_baby"
      ).length;

    page.on(
      "request",
      request => {
        if (
          request.url().includes(
            "official-events-archive.json"
          )
        ) {
          archiveRequestCount++;
        }
      }
    );

    await page.goto(
      "/official.html?view=guide"
    );

    await waitForOfficialCurrent(page);

    await expect(
      page.locator(
        "#catalog-panel-guide"
      )
    ).toBeVisible();

    await expect(
      page.locator(
        "#past-total-count"
      )
    ).toHaveText(
      String(archiveSpots.length)
    );

    expect(archiveRequestCount).toBe(0);

    await expect(
      page.locator(
        "[data-guide-count]"
      ).first()
    ).toHaveText(/^\d+件掲載$/);

    await page.locator(
      "#catalog-tab-past"
    ).click();

    await expect(page).toHaveURL(
      /view=past/
    );

    await expect(
      page.locator(
        "#past-result-summary"
      )
    ).toHaveText(
      /^\d+件を表示しています。$/
    );

    expect(archiveRequestCount).toBe(1);

    await expect(
      page.locator(
        '#past-brand option[value="chiikawa_baby"]'
      )
    ).toHaveText(
      `Chiikawa Baby（${babyArchiveCount}）`
    );

    await page.locator(
      "#past-brand"
    ).selectOption(
      "chiikawa_baby"
    );

    await expect(
      page.locator(
        "#past-result-summary"
      )
    ).toHaveText(`${babyArchiveCount}件を表示しています。`);

    await expect(
      page.locator(
        "#past-groups .official-spot-card"
      )
    ).toHaveCount(babyArchiveCount);

    await page.locator(
      "#past-filter-reset"
    ).click();

    await page.locator(
      "#past-search"
    ).fill("おばけの森");

    await expect(
      page.locator(
        "#past-result-summary"
      )
    ).toHaveText("1件を表示しています。");

    await expect(
      page.locator(
        "#past-groups .official-spot-card h4"
      )
    ).toContainText("おばけの森");

    await page.locator(
      "#past-filter-reset"
    ).click();

    await page.locator(
      "#past-status"
    ).selectOption("cancelled");

    await page.locator(
      "#past-brand"
    ).selectOption("chiikawa");

    await page.locator(
      "#past-sort"
    ).selectOption("oldest");

    await expect(page).toHaveURL(
      /view=past.*brand=chiikawa.*status=cancelled.*sort=oldest/
    );

    await expect(
      page.locator(
        "#past-result-summary"
      )
    ).toHaveText("1件を表示しています。");

    await expect(
      page.locator(
        "#past-groups .official-spot-card h4"
      )
    ).toContainText("池袋");

    await expect(
      page.locator(
        '#past-brand option[value="chiikawa"]'
      )
    ).toHaveText(
      /^ちいかわ（その他公式・POP UP）（1）$/
    );

    await page.locator(
      "#catalog-tab-guide"
    ).click();

    await expect(page).toHaveURL(
      /view=guide/
    );

    await page.goBack();

    await expect(
      page.locator(
        "#catalog-panel-past"
      )
    ).toBeVisible();

    await expect(
      page.locator("#past-status")
    ).toHaveValue("cancelled");

    await expect(
      page.locator("#past-brand")
    ).toHaveValue("chiikawa");

    await expect(
      page.locator("#past-sort")
    ).toHaveValue("oldest");

    await expect(
      page.locator(
        "#past-result-summary"
      )
    ).toHaveText("1件を表示しています。");

    expect(archiveRequestCount).toBe(1);
  }
);


test(
  "都道府県を選ぶと該当地域へ地図を移動する",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    await page.locator(
      "#prefecture-filter"
    ).selectOption("大阪府");

    await page.waitForFunction(
      () => {
        const center =
          map.getCenter();

        return (
          center.lat > 33 &&
          center.lat < 36 &&
          center.lng > 134 &&
          center.lng < 137 &&
          map.getZoom() <= 10
        );
      }
    );

    await page.locator(
      "#prefecture-filter"
    ).selectOption("北海道");

    await page.waitForFunction(
      () => {
        const center =
          map.getCenter();

        return (
          Math.abs(center.lat - 43.0618) < 0.1 &&
          Math.abs(center.lng - 141.3545) < 0.1 &&
          map.getZoom() === 9
        );
      }
    );
  }
);


test(
  "公式一覧をスマートフォン幅で操作できる",
  async ({ page }) => {
    await page.setViewportSize({
      width: 390,
      height: 844
    });

    await page.goto("/official.html");
    await waitForOfficialCurrent(page);

    await expect(
      page.locator("#current-filters")
    ).toBeHidden();

    await expect(
      page.locator(
        "#current-filter-toggle"
      )
    ).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    await expectMinTouchTarget(
      page,
      "#current-filter-toggle"
    );

    await page.locator(
      "#current-filter-toggle"
    ).click();

    await expect(
      page.locator("#current-filters")
    ).toBeVisible();

    for (
      const selector of [
        ".site-nav-link",
        ".catalog-tab",
        "#current-search",
        "#current-prefecture",
        "#current-kind",
        "#current-brand",
        "#current-status",
        "#current-reservation",
        "#current-saved",
        "#current-sort",
        "#current-filter-reset",
        "#current-share-filters",
        ".spot-card-save-button",
        ".spot-card-action"
      ]
    ) {
      await expectMinTouchTarget(
        page,
        selector
      );
    }

    await page.locator(
      "#current-kind"
    ).selectOption(
      "permanent-shop"
    );

    await expect(
      page.locator(
        "#current-filter-toggle-summary"
      )
    ).toHaveText(
      "1個の設定を適用中"
    );

    await page.locator(
      "#current-filter-toggle"
    ).click();

    await expect(
      page.locator("#current-filters")
    ).toBeHidden();

    await expect(
      page.locator(
        "#current-active-filters"
      )
    ).toBeVisible();

    const hasHorizontalOverflow =
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
      );

    expect(
      hasHorizontalOverflow
    ).toBe(false);
  }
);


test(
  "日付の候補を少ない操作で絞り込み、URLへ復元できる",
  async ({ page }) => {
    await page.goto("/");
    await waitForSpots(page);

    const todayButton = page.locator(
      '[data-date-quick="today"]'
    );
    await todayButton.click();

    await expect(todayButton).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      page.locator("#active-filter-summary")
    ).toContainText("今日の候補");

    await page.goto("/?when=today");
    await waitForSpots(page);
    await expect(todayButton).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await page.locator(
      '[data-date-quick="upcoming"]'
    ).click();
    await expect(
      page.locator(
        '[data-date-quick="upcoming"]'
      )
    ).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  }
);


test(
  "FirebaseとGA4を本番ドメインだけで有効化する",
  async ({ page }) => {
    const config = JSON.parse(
      await readFile(
        resolve(
          projectDirectory,
          "firebase-config.json"
        ),
        "utf8"
      )
    );

    expect(config.enabled).toBe(true);
    expect(
      config.enabledHosts
    ).toEqual([
      "chiikatsu-map.com",
      "www.chiikatsu-map.com"
    ]);
    expect(
      config.analytics?.enabled
    ).toBe(true);
    expect(
      config.firebase?.measurementId
    ).toBe("G-CXQQ9MEQZZ");

    const firebaseRequests = [];
    page.on(
      "request",
      request => {
        if (
          request.url().includes(
            "/cloud-sync.js"
          ) ||
          request.url().includes(
            "gstatic.com/firebasejs"
          )
        ) {
          firebaseRequests.push(
            request.url()
          );
        }
      }
    );

    await page.goto("/privacy.html");
    await expect(
      page.locator("main")
    ).toContainText(
      "Google Analytics for Firebase"
    );
    await page.waitForTimeout(300);

    expect(firebaseRequests).toEqual([]);
    expect(
      await page.evaluate(
        () =>
          window.ChiikatsuCloudSync
      )
    ).toBeUndefined();
  }
);


test(
  "各ページ右上からGoogle保存を案内できる",
  async ({ page }) => {
    await page.goto("/privacy.html");

    const account =
      page.locator(
        "[data-cloud-header-account]"
      );
    await expect(account).toBeAttached();
    await expect(account).toBeHidden();

    await page.evaluate(() => {
      window.__cloudUiActions = [];
      window.ChiikatsuCloudSync = {
        getState() {
          return {
            available: true,
            signedIn: false,
            syncing: false,
            status: "signed-out",
            needsAccountConfirmation:
              false,
            lastSyncedAt: null
          };
        },
        async signIn() {
          window.__cloudUiActions.push(
            "signIn"
          );
        },
        async syncNow() {
          window.__cloudUiActions.push(
            "syncNow"
          );
        },
        async signOut() {
          window.__cloudUiActions.push(
            "signOut"
          );
        }
      };
      window.dispatchEvent(
        new CustomEvent(
          "chiikatsu:cloud-sync-state",
          {
            detail:
              window.ChiikatsuCloudSync
                .getState()
          }
        )
      );
    });

    await expect(account).toBeVisible();
    const button =
      account.locator(
        "[data-cloud-header-button]"
      );
    await expect(button).toContainText(
      "Googleで保存"
    );
    await expect(button).toContainText(
      "行きたい・行った！を保存"
    );
    await button.click();
    expect(
      await page.evaluate(
        () => window.__cloudUiActions
      )
    ).toContain("signIn");

    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent(
          "chiikatsu:cloud-sync-state",
          {
            detail: {
              available: true,
              signedIn: true,
              syncing: false,
              status: "synced",
              needsAccountConfirmation:
                false,
              lastSyncedAt:
                "2026-08-29T03:00:00.000Z"
            }
          }
        )
      );
    });

    await expect(button).toContainText(
      "Google保存中"
    );
    await expect(button).toContainText(
      "端末間で自動同期"
    );
    await button.click();
    const popover =
      account.locator(
        "[data-cloud-header-popover]"
      );
    await expect(popover).toBeVisible();
    await expect(popover).toContainText(
      "端末を丸ごと上書きせず"
    );
    await popover
      .getByRole("button", {
        name: "今すぐ同期"
      })
      .click();
    expect(
      await page.evaluate(
        () => window.__cloudUiActions
      )
    ).toContain("syncNow");

    await page.setViewportSize({
      width: 390,
      height: 844
    });
    const box =
      await button.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(
      44
    );

    for (
      const url of [
        "/",
        "/official.html",
        "/collaborations.html",
        "/nagano.html",
        "/official-links.html",
        "/journal.html",
        "/privacy.html",
        "/terms.html",
        "/spot/chiikawaland-osaka-umeda/"
      ]
    ) {
      await page.goto(url);
      await expect(
        page.locator(
          "[data-cloud-header-account]"
        )
      ).toBeAttached();
    }
  }
);


test(
  "コラボ一覧を種類・開催状況・年で絞り込める",
  async ({ page }) => {
    const currentRecords = JSON.parse(
      await readFile(
        resolve(
          projectDirectory,
          "data/collaborations-current.json"
        ),
        "utf8"
      )
    );
    const archiveRecords = JSON.parse(
      await readFile(
        resolve(
          projectDirectory,
          "data/collaborations-archive.json"
        ),
        "utf8"
      )
    );

    await page.goto(
      "/collaborations.html"
    );
    await expect(
      page.locator(
        '[data-groups="current"] .collaboration-card'
      )
    ).toHaveCount(currentRecords.length);
    await expect(
      page.locator(
        "#collaboration-current-total"
      )
    ).toHaveText(
      String(currentRecords.length)
    );

    await page.locator(
      '[data-filter="category"][data-list="current"]'
    ).selectOption("experience");
    await page.locator(
      '[data-filter="status"][data-list="current"]'
    ).selectOption("active");

    const activeExperiences =
      currentRecords.filter(
        record =>
          record.category ===
            "experience" &&
          record.status === "active"
      );
    await expect(
      page.locator(
        '[data-groups="current"] .collaboration-card'
      )
    ).toHaveCount(
      activeExperiences.length
    );

    await page.locator(
      '[data-reset="current"]'
    ).click();
    await page.locator(
      "#collaboration-tab-archive"
    ).click();
    await expect(
      page.locator(
        '[data-groups="archive"] .collaboration-card'
      )
    ).toHaveCount(archiveRecords.length);
    await expect(
      page.locator(
        "#collaboration-archive-total"
      )
    ).toHaveText(
      String(archiveRecords.length)
    );

    await page.locator(
      '[data-filter="year"][data-list="archive"]'
    ).selectOption("2023");
    const records2023 =
      archiveRecords.filter(record =>
        record.periods.some(
          period =>
            period.startDate?.startsWith(
              "2023-"
            )
        )
      );
    await expect(
      page.locator(
        '[data-groups="archive"] .collaboration-card'
      )
    ).toHaveCount(records2023.length);
    await expect(
      page.locator(
        '[data-groups="archive"]'
      )
    ).toContainText(
      "阪急電車×ちいかわ"
    );

    await page.locator(
      "#collaboration-tab-partners"
    ).click();
    const partnerCount = new Set([
      ...currentRecords,
      ...archiveRecords
    ].map(record => record.partner)).size;
    await expect(
      page.locator(
        '[data-groups="partners"] .collaboration-partner-card'
      )
    ).toHaveCount(partnerCount);
    await expect(
      page.locator(
        '[data-groups="partners"]'
      )
    ).toContainText("くら寿司");
    await page.locator(
      '[data-filter="search"][data-list="partners"]'
    ).fill("くら寿司");
    await expect(
      page.locator(
        '[data-groups="partners"] .collaboration-partner-card'
      )
    ).toHaveCount(1);
    await expect(
      page.locator(
        '[data-groups="partners"]'
      )
    ).toContainText("中止");

    await page.setViewportSize({
      width: 390,
      height: 844
    });
    expect(
      await page.evaluate(() => ({
        viewport: window.innerWidth,
        documentWidth:
          document.documentElement.scrollWidth
      }))
    ).toEqual({
      viewport: 390,
      documentWidth: 390
    });
    const sourceLinkBox =
      await page.locator(
        '[data-groups="partners"] summary'
      ).first().boundingBox();
    expect(
      sourceLinkBox?.height
    ).toBeGreaterThanOrEqual(44);
  }
);


test(
  "各ページの共通ナビからナガノ先生の歩みへ移動できる",
  async ({ page }) => {
    const pages = [
      "/",
      "/official.html",
      "/collaborations.html",
      "/journal.html",
      "/privacy.html",
      "/terms.html",
      "/spot/chiikawaland-osaka-umeda/"
    ];

    for (const path of pages) {
      await page.goto(path);
      const historyLink = page.locator(
        'a.site-nav-link[href$="nagano.html"]'
      ).first();
      await expect(historyLink).toBeVisible();
      await expect(historyLink).toHaveText(
        /ナガノ先生の歩み/
      );
    }
  }
);


test(
  "各ページから公式サイト・SNSを開き、確認済みの発信先へ移動できる",
  async ({ page }) => {
    const pages = [
      "/",
      "/official.html",
      "/collaborations.html",
      "/nagano.html",
      "/journal.html",
      "/privacy.html",
      "/terms.html",
      "/spot/chiikawaland-osaka-umeda/"
    ];

    for (const path of pages) {
      await page.goto(path);
      await expect(
        page.locator('a.site-nav-link[href$="official-links.html"]')
      ).toBeVisible();
    }

    await page.goto("/");
    await page.locator('a.site-nav-link[href="official-links.html"]').click();
    await expect(page).toHaveURL(/\/official-links\.html$/);
    await expect(page.locator(".official-links-list a")).toHaveCount(9);
    await expect(
      page.getByRole("link", { name: /めざましテレビチャンネル/ })
    ).toHaveAttribute(
      "href",
      "https://www.youtube.com/channel/UCrrsHarrLoiLTqu1LHxDJpw"
    );

    for (const link of await page.locator(".official-links-list a").all()) {
      await expect(link).toHaveAttribute("href", /^https:\/\//);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390);
  }
);


test(
  "ナガノ先生の歩みを出典付きで絞り込める",
  async ({ page }) => {
    await page.goto("/nagano.html");

    await expect(page.locator("h1")).toHaveText(
      "ナガノ先生の歩み"
    );
    await expect(
      page.locator("#nagano-mentions")
    ).toHaveCount(0);
    await expect(
      page.locator("#nagano-profile")
    ).toBeVisible();
    await expect(
      page.locator("#nagano-profile-name")
    ).toHaveText("ナガノ");
    await expect(
      page.locator("#nagano-profile-works li")
    ).toHaveCount(4);
    await expect(
      page.locator(".nagano-profile-interest-card")
    ).toHaveCount(5);
    await expect(
      page.locator("#nagano-profile-interest-list")
    ).toContainText("ラーメン");
    await expect(
      page.locator("#nagano-profile-interest-list")
    ).toContainText("クリームソーダ");
    await expect(
      page.locator("#nagano-profile-interest-list")
    ).toContainText("キムチ焼きそば");
    await expect(
      page.locator("#nagano-profile-interest-list")
    ).toContainText("ガリガリスパム");
    await expect(
      page.locator("#nagano-history")
    ).toBeHidden();

    const navigationCount = await page.evaluate(
      () => performance.getEntriesByType(
        "navigation"
      ).length
    );
    await page.locator(
      '[data-nagano-tab="history"]'
    ).click();
    await expect(
      page.locator("#nagano-history")
    ).toBeVisible();
    await expect(page).toHaveURL(
      /#nagano-history$/
    );
    await expect(
      page.locator(".nagano-history-item")
    ).toHaveCount(30);
    await expect(
      page.locator("#nagano-history")
    ).toContainText(
      "Nagano’s characters展"
    );
    await expect(
      page.locator(
        '.nagano-history-sources a[href*="1421673317816168450"]'
      )
    ).toHaveCount(0);

    await page.locator(
      '[data-history-filter="milestones"]'
    ).click();

    const filteredCount = await page.locator(
      ".nagano-history-item"
    ).count();
    expect(filteredCount).toBeGreaterThan(0);
    expect(filteredCount).toBeLessThan(30);
    await expect(
      page.locator(
        '[data-history-filter="milestones"]'
      )
    ).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      page.locator("#nagano-history-summary")
    ).toContainText("件を表示");

    await page.locator(
      '[data-nagano-tab="themes"]'
    ).click();
    await expect(
      page.locator("#nagano-themes")
    ).toBeVisible();
    await expect(
      page.locator(".nagano-theme-card")
    ).toHaveCount(5);
    expect(
      await page.evaluate(
        () => performance.getEntriesByType(
          "navigation"
        ).length
      )
    ).toBe(navigationCount);
  }
);


test(
  "手帳でカレンダー・プラン・足あとを一続きで利用できる",
  async ({ page }) => {
    const disabledCloudRequests = [];
    page.on(
      "request",
      request => {
        if (
          request.url().includes(
            "/cloud-sync.js"
          ) ||
          request.url().includes(
            "gstatic.com/firebasejs"
          )
        ) {
          disabledCloudRequests.push(
            request.url()
          );
        }
      }
    );
    await page.addInitScript(() => {
      localStorage.setItem(
        "chiikawa-map-favorites-v1",
        JSON.stringify([
          "chiikawaland-osaka-umeda",
          "nagano-takao-mountain"
        ])
      );
      localStorage.setItem(
        "chiikawa-map-plan-v1",
        JSON.stringify([
          "chiikawaland-osaka-umeda",
          "nagano-takao-mountain",
          "collab-odaiba-obake-forest"
        ])
      );
      localStorage.setItem(
        "chiikawa-map-visited-v1",
        JSON.stringify([
          "chiikawaland-osaka-umeda",
          "nagano-takao-mountain",
          "collab-odaiba-obake-forest",
          "cafe-2021-04-29-ikebukuro-parco"
        ])
      );
      localStorage.setItem(
        "chiikawa-map-visit-details-v1",
        JSON.stringify({
          "chiikawaland-osaka-umeda": {
            visitedAt: "2026-08-20",
            note: "大阪でちい活"
          },
          "nagano-takao-mountain": {
            visitedAt: "2026-07-01",
            note: "高尾山へ"
          }
        })
      );
    });

    await page.goto(
      "/journal.html?view=calendar&date=2026-08-23"
    );
    await expect(
      page.locator("#calendar-grid .calendar-day")
    ).toHaveCount(42);
    await expect(
      page.locator("#calendar-day-count")
    ).toHaveText(/^\d+件$/);
    await expect(
      page.locator("#calendar-day-list .calendar-event-card")
    ).not.toHaveCount(0);
    await expect(
      page.locator("#calendar-day-list .calendar-event-card")
        .first()
        .locator(".calendar-event-actions a")
    ).toHaveCount(2);

    await page.locator("#plan-tab").click();
    await expect(page).toHaveURL(/view=plan/);
    await expect(
      page.locator("#plan-summary-count")
    ).toHaveText("3");
    await expect(
      page.locator("#plan-list .plan-stop")
    ).toHaveCount(3);
    await expect(
      page.locator("#plan-route")
    ).toHaveAttribute("aria-disabled", "false");

    await page.locator("#activity-tab").click();
    await expect(page).toHaveURL(/view=activity/);
    await expect(
      page.locator("#activity-visited-total")
    ).toHaveText("4");
    await expect(
      page.locator("#activity-prefecture-total")
    ).toHaveText("2");
    await expect(
      page.locator("#recent-activity-list")
    ).toContainText("大阪梅田店");
    await expect(
      page.locator(
        "#activity-progress .activity-progress-item"
      )
    ).toHaveCount(4);
    await expect(
      page.locator(
        "#activity-brand-collections .activity-brand-card"
      )
    ).not.toHaveCount(0);
    await expect(
      page.locator("#activity-event-history")
    ).toContainText("2021年");
    await expect(
      page.locator("#activity-next-summary")
    ).toContainText("件の候補");
    await expect(
      page.locator("#cloud-sync-card")
    ).toBeHidden();
    expect(
      disabledCloudRequests
    ).toEqual([]);
    await expect(
      page.locator(
        'a[href="privacy.html"]'
      ).last()
    ).toBeVisible();

    await page.evaluate(() => {
      window.__activityImageTexts = [];
      const originalFillText =
        CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText =
        function captureActivityImageText(
          text,
          ...args
        ) {
          window.__activityImageTexts.push(
            String(text)
          );
          return originalFillText.call(
            this,
            text,
            ...args
          );
        };
    });

    const downloadPromise =
      page.waitForEvent("download");
    await page.locator(
      "#activity-share-image"
    ).click();
    const download =
      await downloadPromise;
    expect(
      download.suggestedFilename()
    ).toMatch(
      /^watashi-no-chiikatsu-\d{4}-\d{2}-\d{2}\.png$/
    );
    expect(
      await page.evaluate(
        () =>
          window.__activityImageTexts
      )
    ).toEqual(
      expect.arrayContaining([
        "ブランド別コレクション",
        "ちいかわらんど",
        "ちいかわラーメン 豚",
        "ちいかわもぐもぐ本舗",
        "ちいかわベビーカステラ",
        "まじかるちいかわ",
        "ちいかわ焼き",
        "ナガノマーケット",
        "ちいかわレストラン",
        "シーサーのおみやげやさん"
      ])
    );

    await page.evaluate(() => {
      window.__activityXIntent = "";
      Object.defineProperty(
        navigator,
        "clipboard",
        {
          configurable: true,
          value: {
            async write() {
              throw new Error(
                "clipboard disabled in test"
              );
            }
          }
        }
      );
      window.open = () => ({
        location: {
          replace(url) {
            window.__activityXIntent =
              url;
          }
        },
        close() {}
      });
    });
    const xDownloadPromise =
      page.waitForEvent("download");
    await page.locator(
      "#activity-share-x"
    ).click();
    await xDownloadPromise;
    await expect.poll(
      () =>
        page.evaluate(
          () =>
            window.__activityXIntent
        )
    ).toContain(
      "twitter.com/intent/tweet"
    );
    const xShare =
      await page.evaluate(() => {
        const intent = new URL(
          window.__activityXIntent
        );
        return {
          text:
            intent.searchParams.get(
              "text"
            ),
          hasSeparateUrl:
            intent.searchParams.has(
              "url"
            ),
          expectedUrl:
            new URL(
              "./journal.html?view=activity",
              window.location.href
            ).toString()
        };
      });
    expect(
      xShare.hasSeparateUrl
    ).toBe(false);
    expect(xShare.text).toContain(
      "#ちい活MAP #ちいかわ #ちい活\n" +
        xShare.expectedUrl
    );
  }
);


test(
  "公式一覧とスポット個別ページで今日のプランを共有する",
  async ({ page }) => {
    await page.goto("/official.html");
    await waitForOfficialCurrent(page);

    const planButton = page.locator(
      ".official-spot-card",
      {
        hasText:
          "ちいかわらんど 大阪梅田店"
      }
    ).locator(
      ".spot-card-save-plan"
    );
    await planButton.click();
    await expect(planButton).toHaveClass(/is-active/);

    const savedPlan = await page.evaluate(
      () => JSON.parse(
        localStorage.getItem(
          "chiikawa-map-plan-v1"
        ) || "[]"
      )
    );
    expect(savedPlan).toHaveLength(1);

    await page.goto(
      "/spot/chiikawaland-osaka-umeda/"
    );
    await expect(page).toHaveTitle(
      /ちいかわらんど 大阪梅田店/
    );
    await expect(
      page.locator('link[rel="canonical"]')
    ).toHaveAttribute(
      "href",
      "https://chiikatsu-map.com/spot/chiikawaland-osaka-umeda/"
    );

    const favoriteButton = page.locator(
      '[data-save-type="favorite"]'
    );
    await favoriteButton.click();
    await expect(favoriteButton).toHaveClass(/is-active/);
    await expect(
      page.locator('[data-save-type="plan"]')
    ).toHaveClass(/is-active/);
    await expect(
      page.locator(".spot-page-actions .is-primary")
    ).toHaveAttribute(
      "href",
      "../../?spot=chiikawaland-osaka-umeda"
    );
  }
);


test(
  "終了済み個別ページを検索対象外にし、ホーム画面追加の案内を任意表示する",
  async ({ page }) => {
    await page.goto(
      "/spot/collab-odaiba-obake-forest/"
    );
    await expect(
      page.locator('meta[name="robots"]')
    ).toHaveAttribute(
      "content",
      "noindex,follow"
    );

    await page.goto("/journal.html");
    await expect(
      page.locator('link[rel="manifest"]')
    ).toHaveAttribute(
      "href",
      "manifest.webmanifest"
    );
    await page.locator(
      "[data-home-screen]"
    ).click();
    await expect(
      page.locator("#home-screen-help")
    ).toBeVisible();
    await expect(
      page.locator("#home-screen-help")
    ).toContainText(
      "ホーム画面"
    );
  }
);


test(
  "亀戸店の撮影・投稿ルールを地図と個別ページで案内する",
  async ({ page }) => {
    await page.goto(
      "/?spot=nagano-ramen-jiro-kameido"
    );
    await waitForSpots(page);

    const mapNotice = page.locator(
      ".spot-important-notice"
    );
    await expect(mapNotice).toBeVisible();
    await expect(mapNotice).toContainText(
      "ラーメン以外の写真・動画"
    );
    await expect(mapNotice).toContainText(
      "SNS投稿"
    );

    await page.goto(
      "/spot/nagano-ramen-jiro-kameido/"
    );
    const pageNotice = page.locator(
      ".spot-page-important-notice"
    );
    await expect(pageNotice).toBeVisible();
    await expect(pageNotice).toContainText(
      "現地掲示と店舗公式X"
    );
  }
);


test(
  "利用条件で通常のURL共有と無断転用の範囲を確認できる",
  async ({ page }) => {
    await page.goto("/terms.html");
    await expect(page).toHaveTitle(
      /利用条件・権利表記/
    );
    await expect(
      page.locator("#main-content")
    ).toContainText(
      "サイトや個別ページへのリンク"
    );
    await expect(
      page.locator("#main-content")
    ).toContainText(
      "オープンソースではありません"
    );
    await expect(
      page.getByRole("link", {
        name: "LICENSEを確認する"
      })
    ).toHaveAttribute(
      "href",
      /github\.com\/route0254\/chiikawa-map\/blob\/main\/LICENSE/
    );
  }
);

test("unopened Osaka permanent store remains searchable but is excluded from today and nearby until opening", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-02T03:00:00Z"));
  await page.goto("/");
  await expect(page.locator(".leaflet-marker-icon").first()).toBeVisible();
  await page.locator("#spot-search").fill("ちいかわパークストア 大阪");
  await page.locator("#spot-search").blur();
  await page.locator("#recent-additions-title").click();
  await page.locator("#list-view-button").click();
  await expect(page.locator(".spot-list-card h3", { hasText: "ちいかわパークストア 大阪" })).toHaveCount(1);
  await page.getByRole("button", { name: "今日の候補", exact: true }).click();
  await expect(page.locator(".spot-list-card h3", { hasText: "ちいかわパークストア 大阪" })).toHaveCount(0);
  await page.goto("/?spot=chiikawaland-osaka-umeda");
  await expect(page.locator(".spot-nearby-card")).toBeVisible();
  await expect(page.locator(".spot-nearby-card")).not.toContainText("ちいかわパークストア 大阪");
  await expect(page.locator(".spot-nearby-card")).not.toContainText("ナガノマーケット UMEDA");
  await page.clock.setFixedTime(new Date("2026-11-24T03:00:00Z"));
  await page.goto("/");
  await page.locator("#spot-search").fill("ちいかわパークストア 大阪");
  await page.locator("#spot-search").blur();
  await page.locator("h1").first().click();
  await page.locator("#list-view-button").click();
  await page.getByRole("button", { name: "今日の候補", exact: true }).click();
  await expect(page.locator(".spot-list-card h3", { hasText: "ちいかわパークストア 大阪" })).toHaveCount(1);
});

test("closed Midtown shop remains historical but is excluded from today and nearby suggestions", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-02T03:00:00Z"));
  await page.goto("/");
  await expect(page.locator("#result-count")).toHaveText(/^\d+件表示$/);
  await page.locator("#spot-search").fill("RECIPE & MARKET");
  await page.locator("#spot-search").blur();
  await expect(page.locator("#spot-search")).toHaveValue("RECIPE & MARKET");
  await page.locator("#recent-additions-title").click();
  await page.locator("#list-view-button").click();
  await expect(page.locator(".spot-list-card h3", { hasText: "RECIPE & MARKET 東京ミッドタウン店" })).toHaveCount(1);
  await page.getByRole("button", { name: "今日の候補", exact: true }).click();
  await expect(page.locator(".spot-list-card h3", { hasText: "RECIPE & MARKET 東京ミッドタウン店" })).toHaveCount(0);
  await page.locator("#spot-list-panel").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/closed-today-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.locator("#spot-list-panel").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/closed-today-mobile.png" });
  await page.goto("/?spot=chiikawaland-harajuku");
  await expect(page.locator(".spot-detail-title")).toContainText("原宿");
  await expect(page.locator(".spot-nearby-card")).toBeVisible();
  await expect(page.locator(".spot-nearby-card")).not.toContainText("東京ミッドタウン店");
  await page.locator(".spot-nearby-card").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/closed-nearby-mobile.png" });
  await page.goto("/?spot=nagano-recipe-market-midtown");
  await expect(page.locator(".spot-detail-title")).toContainText("東京ミッドタウン店（営業終了）");
});
