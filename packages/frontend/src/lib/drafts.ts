const drafts = new Map<string, string>();

/** Hands the forked prompt's text to the new session's composer. */
export const setDraft = (base: string, text: string) => drafts.set(base, text);

export function takeDraft(base: string) {
  const text = drafts.get(base) ?? '';
  drafts.delete(base);
  return text;
}
