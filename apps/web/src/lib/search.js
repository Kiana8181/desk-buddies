// Finding characters in the gallery's list. No page needed, so it can be tested alone.
export function search(list, { text = '', category = '' }) {
  const wanted = text.trim().toLowerCase();
  return list.filter((c) => (!category || c.category === category) && `${c.name} ${c.role} ${c.kind}`.toLowerCase().includes(wanted));
}

// The address keeps the search, so it survives the way back from a character.
export function toQuery({ text, category }) {
  const query = new URLSearchParams();
  if (text.trim()) query.set('q', text.trim());
  if (category) query.set('category', category);
  return query.size ? `?${query}` : '';
}
export function fromQuery(address) {
  const query = new URLSearchParams(address);
  return { text: query.get('q') ?? '', category: query.get('category') ?? '' };
}
