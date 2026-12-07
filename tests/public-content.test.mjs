import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const pages = JSON.parse(readFileSync(new URL('../content/public-pages.json', import.meta.url), 'utf8'));

test('PUB-01: the public preview has the required destinations and readable text', () => {
  for (const route of ['/', '/about-us', '/resource-library', '/cancer-specific-resources', '/community-resources-and-experts', '/ramadan', '/blog', '/blog/jobs-not-finished', '/contact-us', '/donate', '/get-involved']) {
    assert.ok(pages[route]?.title, `${route} needs a title`);
    assert.ok(pages[route]?.html.length > 50, `${route} needs source content`);
  }
  assert.equal(Object.keys(pages).filter(route => route.startsWith('/resources/')).length, 11);
});

test('MIG-02: archived copy contains safe markup and uses the captured download assets', () => {
  for (const { html } of Object.values(pages)) {
    assert.doesNotMatch(html, /<(script|style|iframe|form|svg)\b|\bon(?:error|load|click)="|href="(?:javascript|data):/i);
    for (const link of html.matchAll(/href="(\/downloads\/[^"#?]+)"/g)) {
      assert.ok(existsSync(new URL(`../public${link[1]}`, import.meta.url)), `Missing local asset ${link[1]}`);
    }
  }
});

test('MIG-03: inventory records source checksums and the review contains working download files', () => {
  const inventory = readFileSync(new URL('../migration/content-inventory.csv', import.meta.url), 'utf8');
  assert.equal(inventory.match(/,[a-f0-9]{64},/g)?.length, Object.keys(pages).length);
  for (const name of ['five-common-cancers.pdf', 'skin-cancer.pdf', 'cervical-screening.pdf', 'colorectal-screening.pdf']) {
    const path = new URL(`../public/downloads/${name}`, import.meta.url);
    assert.ok(readFileSync(path).subarray(0, 5).equals(Buffer.from('%PDF-')), name);
  }
  const cll = readFileSync(new URL('../public/downloads/chronic-lymphocytic-leukemia.png', import.meta.url));
  assert.equal(cll.subarray(1, 4).toString(), 'PNG');
});
