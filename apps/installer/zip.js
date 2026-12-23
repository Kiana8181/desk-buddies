// Copies a zip under a new folder name and swaps some files, without unpacking the rest.
// Repacking 250 MB takes many seconds; copying its already packed bytes takes one.
import fs from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';

// rename(name) -> new name. changed: Map of new name -> { data, mode }.
export function rebuildZip(source, target, rename, changed) {
  const zip = fs.readFileSync(source), out = fs.openSync(target, 'w'), central = [];
  let at = 0;
  const write = (b) => { fs.writeSync(out, b); at += b.length; };
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end--;

  // fields: the 22 bytes from "version needed" to the uncompressed size, the same in both kinds of header.
  const add = (name, fields, body, madeBy, attributes) => {
    const label = Buffer.from(name), local = Buffer.alloc(30), entry = Buffer.alloc(46), start = at;
    local.writeUInt32LE(0x04034b50, 0); fields.copy(local, 4); local.writeUInt16LE(label.length, 26);
    write(local); write(label); write(body);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(madeBy, 4); fields.copy(entry, 6); entry.writeUInt16LE(label.length, 28);
    entry.writeUInt32LE(attributes, 38); entry.writeUInt32LE(start, 42);
    central.push(entry, label);
  };

  let p = zip.readUInt32LE(end + 16), count = 0;
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const length = zip.readUInt16LE(p + 28), name = rename(zip.toString('utf8', p + 46, p + 46 + length));
    if (!changed.has(name)) {
      const local = zip.readUInt32LE(p + 42), data = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const fields = Buffer.from(zip.subarray(p + 6, p + 28));
      fields.writeUInt16LE(fields.readUInt16LE(2) | 0x800, 2); // names are UTF-8
      add(name, fields, zip.subarray(data, data + zip.readUInt32LE(p + 20)), zip.readUInt16LE(p + 4), zip.readUInt32LE(p + 38));
      count++;
    }
    p += 46 + length + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  for (const [name, { data, mode = 0o644 }] of changed) {
    const packed = deflateRawSync(data), fields = Buffer.alloc(22), now = new Date();
    fields.writeUInt16LE(20, 0); fields.writeUInt16LE(0x800, 2); fields.writeUInt16LE(8, 4);
    fields.writeUInt16LE((now.getHours() << 11) | (now.getMinutes() << 5), 6);
    fields.writeUInt16LE(((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), 8);
    fields.writeUInt32LE(crc32(data), 10); fields.writeUInt32LE(packed.length, 14); fields.writeUInt32LE(data.length, 18);
    add(name, fields, packed, (3 << 8) | 30, ((0o100000 | mode) << 16) >>> 0); // 3: made on Unix, so the mode counts
    count++;
  }
  const start = at, tail = Buffer.alloc(22);
  central.forEach(write);
  tail.writeUInt32LE(0x06054b50, 0); tail.writeUInt16LE(count, 8); tail.writeUInt16LE(count, 10);
  tail.writeUInt32LE(at - start, 12); tail.writeUInt32LE(start, 16);
  write(tail);
  fs.closeSync(out);
}
