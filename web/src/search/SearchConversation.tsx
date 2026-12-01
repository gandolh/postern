import { ConversationLoading, ConversationView } from "../conversation/ConversationView";
import { useLabels } from "../labels/useLabels";
import { formatRoute, withoutConversation, type SearchResultsRoute } from "../shell/router";
import { ConnectionLost } from "../shell/states";
import { useParsedSearch } from "./useParsedSearch";

export function SearchConversation({ route, conversationId }: { route: SearchResultsRoute; conversationId: string }) {
  const labels = useLabels();
  const parsed = useParsedSearch(route.query);
  if (labels.status === "error") {
    return (
      <ConnectionLost title="Your labels didn't load" onRetry={() => void labels.store.sync()}>
        <p>Something went wrong on the way. Try again in a moment.</p>
      </ConnectionLost>
    );
  }
  if (!parsed)
    return (
      <ConversationLoading backHref={formatRoute(withoutConversation(route))} backLabel="Back to search results" />
    );
  return <ConversationView route={route} conversationId={conversationId} label={null} scope={parsed.scope} />;
}
