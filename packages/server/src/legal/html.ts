/** Settings come from whoever runs the server, but a stray < must not break the page. */
export const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const link = (to: string, text: string) => `<a href="${escape(to)}">${text}</a>`;
/** An address or a web page becomes a link. Anything else is shown as it is. */
export function reach(contact: string): string {
  if (/^https?:\/\/\S+$/i.test(contact)) return link(contact, escape(contact.replace(/^https?:\/\//i, '')));
  return /^[^\s@]+@[^\s@]+$/.test(contact) ? link(`mailto:${contact}`, escape(contact)) : escape(contact);
}
/** Names and what is said about each, in two columns or one below the other. */
export const rows = (all: ([name: string, text: string] | null)[]) => `<dl>${all.map((r) => (r ? `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>` : '')).join('\n')}</dl>`;
export const list = (all: string[]) => `<ul>${all.map((t) => `<li>${t}</li>`).join('\n')}</ul>`;
/** What Cloudflare says that it does with the connections that pass through it. Read on 1 January 2027: see docs/privacy.md. */
export const CLOUDFLARE = { contract: 'https://www.cloudflare.com/cloudflare-customer-dpa/', policy: 'https://www.cloudflare.com/privacypolicy/' };
