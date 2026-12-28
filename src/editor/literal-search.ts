import { search, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";

/**
 * Search panel that takes backslashes literally, unless "regexp" is on. By default "\textit" would be read
 * as a tab and "extit". The panel ignores the `literal` option once a field changes, so a filter sets it.
 */
export const literalSearch: Extension = [
  search({ top: true, literal: true }),
  EditorState.transactionFilter.of((transaction) => {
    const needsFix = (query: SearchQuery) => !query.regexp && (!query.literal || query.search.includes("\n"));
    if (!transaction.effects.some((effect) => effect.is(setSearchQuery) && needsFix(effect.value))) return transaction;
    return {
      changes: transaction.changes,
      selection: transaction.selection,
      scrollIntoView: transaction.scrollIntoView,
      effects: transaction.effects.map((effect) => {
        if (!effect.is(setSearchQuery) || !needsFix(effect.value)) return effect;
        const { caseSensitive, regexp, wholeWord, replace } = effect.value;
        // The field holds one line. It would join several selected lines and then find something else.
        const search = effect.value.search.includes("\n") ? "" : effect.value.search;
        return setSearchQuery.of(new SearchQuery({ search, caseSensitive, regexp, wholeWord, replace, literal: true }));
      }),
    };
  }),
];
