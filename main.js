import fs from 'fs';
import { draw, shuffle } from 'radash';
import { configure, crawl, scrape, visit } from 'fetchfox-sdk';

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

  console.log('Number of items:', out.results.items.length);
}

async function crawlForPattern(pattern) {
  const out = await crawl({
    pattern,
    maxVisits: 100,
    proxy: 'auto',
  });

  for (const url of out.results.hits) {
    console.log(url);
  }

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

        // const scopes = out.timer.scopes
        //   .sort((a, b) => a.started - b.started);
        // for (const { name, depth, started, finished } of scopes) {
        //   const took = finished - started;
        //   const indent = '    '.repeat(depth);
        //   console.log(`\t${indent}${name.padEnd(60 - indent.length)}${took}`);
        // }

        return out;
      })());
    }
    const all = await Promise.all(promises);

    for (const out of all) {
      const outs = out.results?.length ? out.results : [out];
      const costPer = (out.metrics?.cost?.total || 999) / (outs.length ||  1);
      for (const { status, bytes, links } of outs) {
        console.log(`${status}\t${bytes}\t${links.markdown}\t${costPer.toFixed(6)}\t${1000 * costPer.toFixed(6)}`);
      }
    }
  }
}

async function main() {
  await visitFromFile('urls/walmart.txt', 10);
  // await visitFromFile('urls/pokemon.txt', 10);
}

main().then(() => process.exit(0));
