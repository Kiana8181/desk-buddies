// Writes the rig and render steps from whatever the last cut produced.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const dir = 'my-character/';
const line = JSON.parse(readFileSync(dir + 'cut.log', 'utf8').match(/CLOSEDMOUTH (\{.*\})/)[1]).line;
const layers = readdirSync(dir + 'layers').filter((f) => f.endsWith('.png') && !f.startsWith('preview')).map((f) => ({ path: dir + 'layers/' + f }));
writeFileSync(dir + 'jobs-rig.json', JSON.stringify([{ tool: 'auto_rig_from_layers', args: { layers, outputPath: dir + 'character.iki', quantizeColors: 256, closedMouth: { line } } }]));
const crop = { x: 170, y: 120, w: 790, h: 860 };
const pose = (name, values) => ({ name, values, crop });
const P = [['rest', {}], ['turn-m', { ParamAngleX: -30 }], ['turn-p', { ParamAngleX: 30 }], ['nod-down', { ParamAngleY: -30 }], ['nod-up', { ParamAngleY: 30 }], ['roll', { ParamAngleZ: 20 }],
  ['shut', { ParamEyeLOpen: 0, ParamEyeROpen: 0 }], ['half', { ParamEyeLOpen: 0.5, ParamEyeROpen: 0.5 }], ['laugh', { ParamEyeLSmile: 1, ParamEyeRSmile: 1, ParamEyeLOpen: 0, ParamEyeROpen: 0, ParamMouthOpenY: 0.7, ParamMouthForm: 1 }], ['mouth', { ParamMouthOpenY: 1 }], ['gaze', { ParamEyeBallX: 1, ParamEyeBallY: 1 }], ['gaze2', { ParamEyeBallX: -1, ParamEyeBallY: -1 }]];
writeFileSync(dir + 'jobs-render.json', JSON.stringify([{ tool: 'render_poses', args: { modelPath: dir + 'character.iki', outDir: dir + 'renders/close', background: '#5a4a8a', poses: P.map((p) => pose(...p)) } }]));
