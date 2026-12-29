// Artwork shares the same coordinate system as the hands and key hit targets in desk.js.
const DEFAULT_ACCENT = '#9eaf8b';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DESK_TOP = 'M196 962H904q17 0 25 16l63 129q8 18-12 18H120q-20 0-12-18l63-129q8-16 25-16Z';
const MOUSE_PAD = 'M-69-56H69q22 0 30 16l18 65q8 28-22 31H-95q-30-3-22-31l18-65q8-16 30-16Z';
const KEYBOARD_CASE = 'M204 990h311q17 0 23 17l18 88q4 22-19 22H186q-23 0-19-22l16-88q4-17 21-17Z';
const MOUSE_CASE = 'M-32 9c0-32 12-53 32-53S32-23 32 9c0 27-12 40-32 40S-32 36-32 9Z';

function channels(color) {
  return [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
}

export function deskArt({ accent, keys, keyHeight, mouse: { x: mouseX, y: mouseY }, lit = null }) {
  // The desktop and playground can load older manifests directly, without Astro's schema.
  const color = typeof accent === 'string' && HEX_COLOR.test(accent) ? accent.toLowerCase() : DEFAULT_ACCENT;
  const tone = `dk-${color.slice(1)}`;
  const base = channels(color);
  const tint = (other, amount) => {
    const mixed = channels(other).map((channel, index) => Math.round(base[index] + (channel - base[index]) * amount));
    return '#' + mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('');
  };

  const accentEdge = tint('#2b303e', .4);
  const accentSheen = tint('#fff8e7', .64);
  const matTop = tint('#31323e', .54);
  const keycaps = keys.map(({ x, y, w, tint: accented }) => `
      <g transform="translate(${x} ${y})">
        <rect y="4" width="${w}" height="${keyHeight}" rx="7" fill="${accented ? accentEdge : '#a47e72'}"/>
        <rect width="${w}" height="${keyHeight - 1}" rx="7" fill="url(#${accented ? tone + '-keys' : 'dk-ivory'})"/>
        <path d="M8 4h${w - 16}" stroke="${accented ? accentSheen : '#fff6e1'}" stroke-width="2" opacity=".77"/>
      </g>`).join('');

  // Characters sit beyond the back edge, so the mouse buttons and wheel face toward the viewer.
  return `<defs>
  <linearGradient id="dk-walnut" x1="10%" y1="0%" x2="82%" y2="100%">
    <stop stop-color="#a9674e"/>
    <stop offset=".45" stop-color="#c18562"/>
    <stop offset="1" stop-color="#d39b71"/>
  </linearGradient>
  <linearGradient id="dk-apron" x2="0%" y2="100%">
    <stop stop-color="#86503f"/>
    <stop offset="1" stop-color="#593747"/>
  </linearGradient>
  <linearGradient id="dk-keyboard" x2="0%" y2="100%">
    <stop stop-color="#4b475d"/>
    <stop offset="1" stop-color="#353245"/>
  </linearGradient>
  <linearGradient id="dk-ivory" x2="0%" y2="100%">
    <stop stop-color="#fff0d1"/>
    <stop offset="1" stop-color="#ddc2a4"/>
  </linearGradient>
  <linearGradient id="${tone}-keys" x2="0%" y2="100%">
    <stop stop-color="${tint("#fff3d9", .36)}"/>
    <stop offset="1" stop-color="${tint("#48545e", .23)}"/>
  </linearGradient>
  <linearGradient id="${tone}-mat" x2="0%" y2="100%">
    <stop stop-color="${matTop}"/>
    <stop offset="1" stop-color="${tint("#29323b", .66)}"/>
  </linearGradient>
  <linearGradient id="dk-mouse-shell" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop stop-color="#fff0cf"/>
    <stop offset=".6" stop-color="#ead4b1"/>
    <stop offset="1" stop-color="#c79d82"/>
  </linearGradient>
  <radialGradient id="${tone}-glow">
    <stop stop-color="${tint("#fff8e7", .56)}"/>
    <stop offset="1" stop-color="${color}" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="dk-surface-clip">
    <path d="${DESK_TOP}"/>
  </clipPath>
</defs>
<g id="desk-surface">
    <path d="M108 1116h884v22q0 22-22 22H130q-22 0-22-22Z" fill="url(#dk-apron)" stroke="#242034" stroke-width="8"/>
    <path d="M130 1149h380m80 0h380" fill="none" stroke="#b97559" stroke-opacity=".55" stroke-width="3"/>
    <path d="${DESK_TOP}" fill="url(#dk-walnut)" stroke="#242034" stroke-width="8"/>
    <g clip-path="url(#dk-surface-clip)" fill="none">
      <path d="M147 984c140-15 317-4 454-1 131 3 222-9 342-4m-818 44c140-22 290-21 454-17 105 2 185-5 379-11m-844 80c177-22 306-4 416-1 150 5 250-19 447-14m-873 45c185-12 287 5 419 3 214-2 291-20 464-10" stroke="#79463e" stroke-opacity=".27" stroke-width="3"/>
      <path d="M129 1096c69-11 87-9 135-8m262-84c37-8 74-7 111-4 41 3 61 1 94-5m-175 7c27-3 52-3 73-1m-68 97c29 1 71-7 110-6m207-67c29-4 52-5 84-7" stroke="#f5c494" stroke-opacity=".38" stroke-width="2.6"/>
      <path d="M197 970H902q11 0 18 13l60 123q5 11-8 11H128q-13 0-8-11l60-123q7-13 17-13Z" stroke="#f5c99c" stroke-opacity=".67" stroke-width="3"/>
    </g>
    <path d="M115 1121q11 7 28 7h814q17 0 28-7" fill="none" stroke="#f0ba86" stroke-opacity=".65" stroke-width="3"/>
    <path d="M524 1132h52l-4 17h-44Z" fill="#492f40" stroke="#332434" stroke-width="2"/>
    <path d="M553 1135a5 5 0 1 0 5 7 5 5 0 0 1-5-7Z" fill="#ebc686"/>
</g>

<g id="desk-mouse-pad" transform="translate(${mouseX - 6} ${mouseY + 2})">
    <path d="${MOUSE_PAD}" transform="translate(0 6)" fill="#663c3c" opacity=".36"/>
    <path d="${MOUSE_PAD}" fill="url(#${tone}-mat)" stroke="#282438" stroke-width="7"/>
    <path d="M-70-47H70q16 0 22 12l17 63q5 18-15 20H-94q-20-2-15-20l17-63q6-12 22-12Z" fill="none" stroke="${tint("#fff3d9", .22)}" stroke-width="2.4" stroke-dasharray="5 5" opacity=".83"/>
    <path d="M-82 33h27m-25 5h15" fill="none" stroke="${tint("#fff3d9", .35)}" stroke-width="2.2" opacity=".62"/>
</g>

<g id="desk-keyboard">
    <path d="${KEYBOARD_CASE}" transform="translate(0 6)" fill="#603d3d" opacity=".38"/>
    <path d="M182 1097h359l11 2v12q0 12-15 12H188q-14 0-14-13v-10Z" fill="#2b293f" stroke="#242034" stroke-width="6"/>
    <path d="${KEYBOARD_CASE}" fill="url(#dk-keyboard)" stroke="#242034" stroke-width="7"/>
    <path d="M204 997h310q12 0 17 13l15 84q3 14-12 14H189q-15 0-12-14l15-84q3-13 12-13Z" fill="#272638" stroke="#676176" stroke-width="2"/>
    <path d="M210 995h46m212 0h26" fill="none" stroke="#b7a4aa" stroke-width="2.2" opacity=".78"/>
    <circle cx="507" cy="995" r="2.6" fill="${tint("#fff8e7", .48)}"/>
    <circle cx="516" cy="996" r="2.2" fill="#ac8791"/>
    <g id="desk-keycaps" data-p="keys">${keycaps}</g>
    <path d="M338 1095h46" fill="none" stroke="#a97f73" stroke-width="2" opacity=".68"/>
    <path d="M196 1092h14m-7-4-5 4 5 4m306-4h14m-5-4 5 4-5 4" fill="none" stroke="${tint("#30323c", .63)}" stroke-width="2" opacity=".8"/>
</g>

<g data-p="lit" style="opacity:${lit ? 1 : 0}">
    <ellipse data-p="halo"${lit ? ` transform="translate(${lit.x + lit.w / 2} ${lit.y + 13})"` : ''} rx="62" ry="38" fill="url(#${tone}-glow)"/>
    <rect data-p="litKey"${lit ? ` x="${lit.x}" y="${lit.y}" width="${lit.w}"` : ''} rx="7" height="${keyHeight - 1}" fill="${tint("#fff8e7", .37)}" stroke="${tint("#fff8e7", .76)}" stroke-width="3"/>
</g>

<g id="desk-mouse" data-p="mouse" transform="translate(${mouseX} ${mouseY})">
    <path d="${MOUSE_CASE}" transform="translate(1 4)" fill="#28322e" opacity=".63"/>
    <path d="${MOUSE_CASE}" fill="#957e76" stroke="#282437" stroke-width="6"/>
    <path d="M-29 6c0-29 11-48 29-48S29-23 29 6c0 24-11 36-29 36S-29 30-29 6Z" fill="url(#dk-mouse-shell)"/>
    <path d="M-22 17c3 14 10 20 22 21 11 0 19-7 23-21" fill="none" stroke="#fff0d0" stroke-width="2.5" opacity=".7"/>
    <path d="M-27 4c16-5 38-5 54 0M0 0v40" fill="none" stroke="#725b64" stroke-width="2.6"/>
    <rect x="-5" y="8" width="10" height="16" rx="5" fill="${matTop}" stroke="#443b4a" stroke-width="1.5"/>
    <path d="M-2 13h4m-4 5h4" stroke="${tint("#fff3d9", .38)}" stroke-width="1.2"/>
    <path d="M-3-23h6" stroke="${tint("#31323e", .43)}" stroke-width="2.8"/>
</g>`;
}
