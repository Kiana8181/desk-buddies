// Geometry shared by the live player and the website's still pictures.
export function armPath(shoulder, x, y) {
  return `M${shoulder.x} ${shoulder.y} Q${(shoulder.x + x) / 2 + shoulder.bend} ${(shoulder.y + y) / 2 + 8} ${x} ${y}`;
}

// The artwork has no arms until someone draws them. This fills in a resting pose
// as text, so the picture is complete before (or without) any JavaScript.
export function stillPose(svg, rig) {
  const set = (text, part, attribute) => text.replace(`data-part="${part}"`, `data-part="${part}" ${attribute}`);
  let out = svg;
  for (const [name, { shoulder, x, y }] of [['typing', rig.typingPaw], ['mouse', rig.mousePaw]]) {
    const d = `d="${armPath(shoulder, x, y)}"`;
    out = set(out, `${name}ArmOutline`, d);
    out = set(out, `${name}ArmFur`, d);
    out = set(out, `${name}Hand`, `transform="translate(${x} ${y})"`);
  }
  return out;
}
