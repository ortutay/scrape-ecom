import fs from 'fs';
import { draw, shuffle } from 'radash';
import { configure, crawl, scrape, visit, extract } from 'fetchfox-sdk';

configure({ host: 'https://api.fetchfox.ai' });

const sleep = (msec) => new Promise(ok => setTimeout(ok, msec));

function readUrls(filename) {
  const data = fs.readFileSync(filename, 'utf-8');
  return data.split('\n').filter(Boolean);
}

async function crawlForPattern(pattern) {
  const out = await crawl({
    pattern,
    maxVisits: 1,
    proxy: 'datacenter',
  });

  for (const url of out.results.hits) {
    console.log(url);
  }

  console.log('Number of hits:', out.results.hits.length);
}

async function runFromFile(filename, num, iterations = 1, template = null) {
  const urls = readUrls(filename);
  return runFromUrls(urls, num, iterations, template);
}

async function runFromUrls(urls, num, options) {
  const iterations = options?.iterations || 1;
  const template = options?.template;
  const stride = options?.stride || 1;

  const method = template ? 'extract' : 'visit';

  const logResult = (out, n) => {
    const tiers = out.metrics.network.slice(0, 5).map(it => `${it.tier}`).join(', ');
    const outs = out.results?.length ? out.results : [out];
    const costPer = (out.metrics?.cost?.total || 999) / (outs.length ||  1);

    if (method == 'extract') {
      const items = out.results?.items || [];
      const statuses = items.map(it => it._status).slice(0, 5).join(', ');
      const preview = JSON.stringify(items).substr(0, 60);

      console.log('out:', out);

      console.log(`${statuses}\t${costPer.toFixed(6)}\t${(1000 * costPer).toFixed(6)}\t${tiers}\t${preview}...`);
    } else {
      const costPer = (out.metrics?.cost?.total || 999) / (outs.length ||  1);
      for (const r of outs) {
        if (r.status == 'error') {
          console.log(r);
        }
        console.log(`${r.status}\t${r.bytes}\t${r.links?.markdown}\t${costPer.toFixed(6)}\t${(1000 * costPer).toFixed(6)}\t${tiers}`);
      }
    }
  }

  for (let i = 0; i < iterations; i++) {
    console.log(`Iteration ${i} visiting ${num} URLs`);

    const sample = [];
    for (let i = 0; i < num; i++) {
      sample.push(draw(urls));
    }
    const promises = [];
    let done = 0;

    for (let i = 0; i < sample.length; i += stride) {
      const urls = sample.slice(i, i + stride);
      promises.push((async () => {
        const start = new Date().getTime();
        const fn = method == 'extract' ? extract : visit;
        const out = await fn({
          urls,
          proxy: 'auto',
          include: ['markdown', 'timer'],
          maxCostPerGb: 12,
          loadWait: 1000,
          template,
          debug: true,
        });
        const took = new Date().getTime() - start;

        done += urls.length;

        // console.log(`${done}/${num}`);
        // console.log('-'.repeat(40));
        // console.log((took / 1000).toFixed(1), 'sec');

        logResult(out, urls.length);

        const scopes = out.debug?.timer?.scopes || [];
        for (const { name, depth, started, finished } of scopes) {
          const took = finished - started;
          const indent = '    '.repeat(depth);
          console.log(`\t${indent}${name.padEnd(60 - indent.length)}${took}`);
        }
        // console.log('-'.repeat(40));

        return out;
      })());
    }

    await Promise.allSettled(promises);

    console.log('-- done --');
    // for (const out of all) {
    //   logResult(out);
    // }
  }
}

async function main() {
  const ecommerceTemplate = 'product name, price, description, and variants. For price, give dictionary with fields for raw, decimal, and currency. For variants, give an array of objects for each variant, where keys are the attribute being that varies, and the values are the value for that attribute.';

  // await runFromFile('urls/pokemon.txt', 400, { template: 'pokemon name and number' });
  // await runFromFile('urls/walmart.txt', 2000, { template: ecommerceTemplate, stride: 1 });

  const promises = [];
  for (let i = 0; i < 8; i++) {
    console.log(i);
    await sleep(1000);

    promises.push(
      runFromFile('urls/netaporter.txt', 200, { template: ecommerceTemplate, stride: 1 })
    );
    console.log(i);
    await sleep(4000);
  }

  await Promise.allSettled(promises);
}

main().then(() => process.exit(0));
