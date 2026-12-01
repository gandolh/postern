import { useMemo } from "react";
import type { ConversationScope } from "../actions/conversation";
import { rowNoun } from "../actions/copy";
import { ConversationList } from "../list/ConversationList";
import type { ListPresentation, ListQuery } from "../list/types";
import { rolesFrom } from "../actions/useMailActions";
import { useLabelsStore } from "../labels/useLabels";
import { usePrefs } from "../prefs/usePrefs";
import type { SearchResultsRoute } from "../shell/router";
import { ListSkeleton } from "../shell/states";
import { useParsedSearch } from "./useParsedSearch";

export interface SearchRouteProps {
  route: SearchResultsRoute;
}

export function SearchRoute({ route }: SearchRouteProps) {
  const parsed = useParsedSearch(route.query);
  const store = useLabelsStore();
  const noun = rowNoun(usePrefs().prefs.conversationView);
  const scope = parsed?.scope ?? "normal";
  const query = useMemo<ListQuery | null>(() => {
    if (!parsed) return null;
    const scopeInfo: ConversationScope = { kind: scope, roles: rolesFrom(store) };
    return { filter: parsed.filter, scope: scopeInfo, searchSnippets: true };
  }, [parsed, scope, store]);

  if (!parsed || !query) {
    return (
      <section className="flex min-h-full flex-col" aria-labelledby="search-title">
        <h1 id="search-title" className="sr-only">
          Search results
        </h1>
        <ListSkeleton label="Loading search results" />
      </section>
    );
  }

  const presentation: ListPresentation = {
    currentLabelId: undefined,
    senderMode: "from",
    canArchive: scope === "normal",
    deleteForever: scope !== "normal",
    notSpam: scope === "spam",
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {parsed.warnings.length > 0 && (
        <ul
          className="m-0 flex-none list-none border-b border-border bg-surface-sunken px-4 py-2 text-sm text-text-muted"
          aria-label="Notes about this search"
        >
          {parsed.warnings.map((w, i) => (
            <li key={`${w.kind}-${i}`}>{w.message}</li>
          ))}
        </ul>
      )}
      <div className="min-h-0 flex-[1_1_auto]">
        <ConversationList
          query={query}
          presentation={presentation}
          title="Search results"
          heading="Search results"
          allLabel="that match this search"
          route={route}
          labelRoute={null}
          emptyMessage={`No ${noun}s match this search`}
        />
      </div>
    </div>
  );
}
