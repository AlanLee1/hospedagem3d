export interface ContentHasher {
  /** Short, stable hash of a text (used for ETags). */
  hash(text: string): string;
}
