#!/bin/sh
# picture -> layers -> cleaned layers -> model -> test renders
set -e
cd "$(dirname "$0")"
node iki-tool.mjs my-character/jobs-cut.json > my-character/cut.log
grep -q '^CUT pass' my-character/cut.log || { grep -E 'FAIL|INVALID' my-character/cut.log; exit 1; }
node clean-layers.mjs
node make-jobs.mjs
node iki-tool.mjs my-character/jobs-rig.json > my-character/rig.log
node iki-tool.mjs my-character/jobs-render.json > my-character/render.log
node sheet.mjs my-character/renders/a.png rest turn-m turn-p nod-down nod-up roll
node sheet.mjs my-character/renders/b.png shut half laugh mouth gaze gaze2
# hand the result to the character the site and the app use
cp my-character/character.iki ../../characters/rowan/model.iki
node -e "require('sharp')('my-character/picture.png').resize(1100, 1100).webp({ quality: 90, alphaQuality: 100 }).toFile('../../characters/rowan/picture.webp')"
