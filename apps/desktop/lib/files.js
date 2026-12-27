import fs from 'node:fs/promises';

// Write a copy, then swap it in: a crash halfway never leaves half a file.
let copies = 0;
export async function writeWhole(file, data) {
  const copy = `${file}.${process.pid}-${++copies}.tmp`;
  try {
    await fs.writeFile(copy, data, { flush: true });
    await fs.rename(copy, file);
  } catch (error) {
    await fs.rm(copy, { force: true });
    throw error;
  }
}

export async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}
