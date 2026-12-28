/** Keys that pandoc reads completely without braces: words, joined by single punctuation characters. */
const PLAIN_KEY = /^[\p{L}\p{N}_]+(?:[:.#$%&\-+?<>~/][\p{L}\p{N}_]+)*$/u;

export function pandocCitation(key: string): string {
  return PLAIN_KEY.test(key) ? `[@${key}]` : `[@{${key}}]`;
}
