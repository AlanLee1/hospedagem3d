import { baseTokenVariables, toCssBlock } from './tokens';

const STYLE_ID = 'r3d-base-tokens';

/** Injects the C1 base tokens as :root custom properties once per document. */
export function ensureBaseTokens(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = toCssBlock(':root', { '--radius-scale': '1', ...baseTokenVariables() });
  doc.head.prepend(style);
}
