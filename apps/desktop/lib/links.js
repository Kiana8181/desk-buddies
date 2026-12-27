// The website can open the library on one character: desk-buddies://character/rowan
// A link only selects. Any page can send one, so it must never install, remove or show anything by itself.
import { isId } from '../../../packages/catalog/format.js';

export const LINK_SCHEME = 'desk-buddies';

export function characterFromLink(link) {
  const [, id] = String(link).match(/^desk-buddies:\/\/character\/([^/?#]+)\/?$/) ?? [];
  return isId(id) ? id : null;
}

export const linkIn = (args) => args.map(characterFromLink).find(Boolean) ?? null;
