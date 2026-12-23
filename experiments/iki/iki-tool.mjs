// Runs Iki's local tools from the command line: node iki-tool.mjs jobs.json
// jobs.json = [{ "tool": "...", "args": { ... } }]. "@file.json" as a value loads that file.
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
const load = (v) => typeof v === 'string' && v.startsWith('@') ? JSON.parse(readFileSync(v.slice(1), 'utf8'))
  : Array.isArray(v) ? v.map(load) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, load(x)])) : v;
const client = new Client({ name: 'desk-buddies', version: '0.0.1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: ['node_modules/@ikijs/mcp/dist/cli.js'], cwd: process.cwd() }));
for (const { tool, args } of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
  const r = await client.callTool({ name: tool, arguments: load(args) }, undefined, { timeout: 170000 });
  console.log(`## ${tool}${r.isError ? ' ERROR' : ''}`);
  for (const c of r.content) if (c.type === 'text') console.log(c.text);
}
await client.close();
