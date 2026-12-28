import { search, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";

/**
 * Search panel that takes backslashes literally, unless "regexp" is on. By default "\textit" would be read
 * as a tab and "extit". The panel ignores the `literal` option once a field changes, so a filter sets it.
 */
export const literalSearch: Extension = [
  search({ top: true, literal: true }),
  EditorState.transactionFilter.of((transaction) => {
    const isPlain = (query: SearchQuery) => !query.regexp && !query.literal;
    if (!transaction.effects.some((effect) => effect.is(setSearchQuery) && isPlain(effect.value))) return transaction;
    return {
      changes: transaction.changes,
      selection: transaction.selection,
      scrollIntoView: transaction.scrollIntoView,
      effects: transaction.effects.map((effect) => {
        if (!effect.is(setSearchQuery) || !isPlain(effect.value)) return effect;
        const { search, caseSensitive, regexp, wholeWord, replace } = effect.value;
        return setSearchQuery.of(new SearchQuery({ search, caseSensitive, regexp, wholeWord, replace, literal: true }));
      }),
    };
  }),
];
