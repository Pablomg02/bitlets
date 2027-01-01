/** What a guest needs to go back to their bit after reloading the page. An account is recognised by its session. It lasts as long as the tab, and goes as soon as it is of no use. */
const KEY = 'bitlets-back';
export function keepToken(token: string | null) { try { if (token) sessionStorage.setItem(KEY, token); else sessionStorage.removeItem(KEY); } catch { /* A blocked store only means that they cannot go back after reloading. */ } }
export function keptToken(): string | null { try { return sessionStorage.getItem(KEY); } catch { return null; } }
