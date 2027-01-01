/** Which version of the game this is. Each build writes it here from the variable VERSION: see `versionFrom`. */
declare const __VERSION__: string | undefined;

/** What somebody has said in VERSION, such as `0.1.0`. Without anything it is a build for oneself. */
export function versionFrom(said = ''): string {
  const v = said.trim(); if (!v) return 'dev';
  if (!/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(v)) throw new Error(`Expected VERSION to be like 0.1.0, without a v in front, but got "${said}"`);
  return v;
}
export const VERSION: string = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

/** Until 1.0.0 the game changes a lot, and the progress of everybody may go back to zero. Everything that says so asks here, so it goes by itself. */
export const isAlpha = (version = VERSION) => version === 'dev' || version.startsWith('0.');

/** Pages of GitHub that start like a repository and are not. */
const NOT_OWNERS = 'apps|collections|enterprise|features|marketplace|orgs|search|settings|sponsors|topics|users';
const REPOSITORY = new RegExp(`^(https?://(?:www\\.)?github\\.com/(?!(?:${NOT_OWNERS})/)[a-z\\d][a-z\\d-]*/)([\\w.-]+)(?:[/?#]|$)`, 'i');
/** Where the changes of each version are, given where the code is: the releases of a repository on GitHub or, anywhere else, the code. */
export function changesIn(source: string): string { const [, owner, name = ''] = REPOSITORY.exec(source) ?? [], repository = name.replace(/\.git$/i, ''); return owner && /[^.]/.test(repository) ? `${owner}${repository}/releases` : source; }
