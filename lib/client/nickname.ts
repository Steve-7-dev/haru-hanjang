/** Prefer nickname → displayName → username for UI labels. */
export function displayNickname(person: {
  nickname?: string | null;
  displayName?: string | null;
  username?: string | null;
} | null | undefined): string {
  if (!person) return '';
  return (person.nickname || person.displayName || person.username || '').trim();
}
