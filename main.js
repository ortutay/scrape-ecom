console.log('[runworkers] Top of main.js');

import fs from 'fs';
import { draw, shuffle } from 'radash';
import { configure, crawl, scrape, visit } from 'fetchfox-sdk';

console.log('[runworkers] After main.js imports');

configure({
  host: 'https://staging.api.fetchfox.ai',
});

function readUrls(filename) {
  const data = fs.readFileSync(filename, 'utf-8');
  return data.split('\n').filter(Boolean);
}

async function scrapeForPattern() {
  console.log('crawl');
  const out = await scrape({
    pattern: 'https://www.walmart.com/ip/**',
    template: 'product name, price, description, and variants. For price, give dictionary with fields for raw, decimal, and currency. For variants, give an array of objects for each variant, where keys are the attribute being that varies, and the values are the value for that attribute.',
    maxVisits: 200,
    maxExtracts: 200,
    proxy: 'auto',
  });

  for (const item of out.results.items) {
    console.log(item);
  }

  console.log('Metrics:', out.metrics);
  console.log('Cost:', out.metrics?.cost);
  console.log('Number of items:', out.results.items.length);
}

async function crawlForPattern(pattern) {
  console.log('crawl');
  const out = await crawl({
    pattern,
    maxVisits: 100,
    proxy: 'auto',
  });

  console.log('out:', out);
  for (const url of out.results.hits) {
    console.log(url);
  }

  console.log(out.metrics);
  console.log('Number of hits:', out.results.hits.length);
}

async function visitFromFile(filename, num, iterations = 1) {
  const urls = readUrls(filename);

  for (let i = 0; i < iterations; i++) {
    console.log(`Iteration ${i} visiting ${num} URLs`);

    const sample = [];
    for (let i = 0; i < num; i++) {
      sample.push(draw(urls));
    }
    const promises = [];

    const stride = 10;
    for (let i = 0; i < sample.length; i += stride) {
      const urls = sample.slice(i, i + stride);
      // console.log(`Send batch of ${urls.length}, first: ${urls[0]}`);
      promises.push((async () => {
        const start = new Date().getTime();
        const out = await visit({
          urls,
          proxy: 'auto',
          include: ['markdown', 'timer'],
          headless: true,
        });
        const took = new Date().getTime() - start;
        console.log((took / 1000).toFixed(1), 'sec');

        const scopes = out.timer.scopes
          .sort((a, b) => a.started - b.started);

        for (const { name, depth, started, finished } of scopes) {
          const took = finished - started;
          const indent = '    '.repeat(depth);
          // console.log(`\t${indent}${name.padEnd(60 - indent.length)}${took}`);
        }

        return out;
      })());
    }
    const all = await Promise.all(promises);

    for (const out of all) {
      const outs = out.results?.length ? out.results : [out];
      for (const { status, bytes, links } of outs) {
        console.log(`${status}\t${bytes}\t${links.markdown}`);
      }
    }

    // all.forEach(it => console.log(`${it[0]}\t${it[1]}\t${it[2]}`));
  }
}

async function main() {
  await visitFromFile('urls/walmart.txt', 80);
  // await visitFromFile('urls/pokemon.txt', 50);
}

main().then(() => process.exit(0));
