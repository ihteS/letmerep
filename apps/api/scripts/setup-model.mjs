import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const dir = resolve(import.meta.dirname, '../../../dist/models');
const file = resolve(dir, 'qwen.gguf');
const url = 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf';
const expected = '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e';

async function check(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw new Error('Unexpected model checksum for ' + path);
}

await mkdir(dir, { recursive: true });
try {
  await check(file);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  console.log('Downloading Qwen2.5 1.5B Instruct (1.12 GB)…');
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error('Download failed with HTTP ' + response.status);
  const temp = file + '.' + process.pid + '.part';
  try {
    await pipeline(response.body, createWriteStream(temp, { flags: 'wx' }));
    await check(temp);
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}
console.log('Verified model at ' + file);
