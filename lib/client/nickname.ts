/** Prefer nickname → displayName → username for editable/settings labels. */
export function displayNickname(person: {
  nickname?: string | null;
  displayName?: string | null;
  username?: string | null;
} | null | undefined): string {
  if (!person) return '';
  return (person.nickname || person.displayName || person.username || '').trim();
}

/** Prefer username/handle for author-facing public surfaces. */
export function displayHandle(person: {
  username?: string | null;
  nickname?: string | null;
  displayName?: string | null;
} | null | undefined): string {
  if (!person) return '';
  return (person.username || person.nickname || person.displayName || '').trim();
}
