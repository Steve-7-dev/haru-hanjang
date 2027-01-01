export const GLASS_DROPDOWN_EVENT = 'haru-glass-dropdown';

export function announceGlassDropdown(id: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(GLASS_DROPDOWN_EVENT, { detail: id }));
}

export function subscribeGlassDropdown(id: string, onOtherOpen: () => void) {
  function handler(event: Event) {
    if ((event as CustomEvent<string>).detail === id) return;
    onOtherOpen();
  }
  window.addEventListener(GLASS_DROPDOWN_EVENT, handler);
  return () => window.removeEventListener(GLASS_DROPDOWN_EVENT, handler);
}
