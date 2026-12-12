# Amazon Toolkit v1.8.2

Based on the unified Chrome extension v1.8.0. Includes Amazon search, wishlist organization, book comparisons, description-based searches and always-available stop controls.

## Wishlist sorting
- 「追加が新しい順」 uses the date Amazon exposes for each wishlist entry, not the product's publication date or when this extension collected it.
- When an entry has no readable date, it appears after dated entries. If no entry has a date, the grid follows the current Amazon order (items only in the local cache follow after those on the live page).
- 「Amazonの表示順」 follows the native page. AI results keep their relevance order. Existing tags and export formats do not change.

## Amazon元の表示
Click 「Amazon元の表示」 to remove the Toolkit panel and floating controls and return to Amazon's own wishlist for this page. The switch does not erase settings or tags. Reload the page to show the Toolkit again.
The switch stops list collection and cancels in-progress price/description checks. No further AI batches are started after the switch; a batch already handed off may finish.

## Install
1. On this branch, choose **Code → Download ZIP**.
2. Extract the downloaded archive.
3. Open `chrome://extensions/` and turn on **Developer mode**.
4. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.

See `README.txt` for feature details. To preserve Chrome extension storage, update the original extension folder and reload it when possible; back up important data first.

The source in this release branch is independently versioned; the original `main` branch remains unchanged.

**Version:** 1.8.2. **Testing:** browser simulation, not guaranteed on live sites.
## Repeat the wishlist regression test

With Node.js and Playwright installed, run `node tests/wishlist-sort.cjs` using Playwright Chromium.
With a Chromium build that cannot load extensions, set `AMTK_MOCK_STORAGE=1` and optionally `CHROMIUM=/path/to/chromium`.
The test uses mock wishlist pages and no Amazon account. The v1.8.1 checks passed in Chromium with mocked extension storage; live Amazon behavior was not tested.
