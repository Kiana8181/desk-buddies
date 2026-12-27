// The network cost of opening a page for the first time: node tools/bench/website.mjs <address> [<address> ...]
// Bytes are what really crossed the wire, so compression counts. The page is left alone for four seconds.
import { chromium } from 'playwright';

const browser = await chromium.launch();
for (const address of process.argv.slice(2)) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  const cdp = await page.context().newCDPSession(page), kinds = new Map(), requests = new Map();
  await cdp.send('Network.enable');
  cdp.on('Network.responseReceived', ({ requestId, type, response }) => requests.set(requestId, { type, url: response.url }));
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const { type, url } = requests.get(requestId) ?? {};
    if (!url || url.startsWith('data:') || url.startsWith('blob:')) return;
    const kind = kinds.get(type) ?? { requests: 0, bytes: 0 };
    kind.requests++; kind.bytes += encodedDataLength; kinds.set(type, kind);
  });
  await page.goto(address, { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const timing = await page.evaluate(() => ({ load: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd), paint: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0) }));
  const all = [...kinds.values()];
  console.log(JSON.stringify({ address, requests: all.reduce((n, k) => n + k.requests, 0), kB: Math.round(all.reduce((n, k) => n + k.bytes, 0) / 1000), firstPaintMs: timing.paint, loadMs: timing.load, byType: Object.fromEntries([...kinds].map(([t, k]) => [t, `${k.requests} x, ${Math.round(k.bytes / 1000)} kB`])) }));
  await page.context().close();
}
await browser.close();
