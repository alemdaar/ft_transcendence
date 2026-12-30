import { useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Compass, Inbox, UsersRound } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import useGroups from "../../hooks/useGroups";
import { isSearchable, limitSearch, matchKeywords, maxGroupSearchLength } from "../../utils/search";
import SectionTabs from "../ui/SectionTabs";
import GroupFilters from "./GroupFilters";
import GroupList from "./GroupList";
import GroupPagination from "./GroupPagination";
import GroupIncomingRequests from "./GroupIncomingRequests";

const primaryTabs = [
  { value: "mine", label: "My Groups", icon: UsersRound },
  { value: "discover", label: "Discover", icon: Compass },
  { value: "requests", label: "Requests", icon: Inbox },
];

const requestTabs = [
  { value: "incoming", label: "Incoming" },
  { value: "pending", label: "Sent" },
];
const validScopes = ["mine", "discover", "pending", "incoming"];

export default function GroupBrowser({ initialScope, onCreate, onChanged }) {
  const tabsId = useId();
  const requestTabsId = tabsId + "-request-types";
  const { user } = useAuth();
  const [incomingCount, setIncomingCount] = useState(null);
  const [params, setParams] = useSearchParams();
  const requestedScope = params.get("view") || initialScope;
  const scope = validScopes.includes(requestedScope) ? requestedScope : "discover";
  const incoming = scope === "incoming";
  const requestsView = incoming || scope === "pending";
  const primaryView = requestsView ? "requests" : scope;
  const tabs = primaryTabs.map(tab => tab.value === "requests"
    ? { ...tab, count: incomingCount?.userId === user?.id ? incomingCount?.count : null }
    : tab);
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2147483647 ? requestedPage : 1;
  const requestedType = params.get("type");
  const type = requestedType === "general" || requestedType === "team" ? requestedType : "";
  const search = limitSearch(params.get("search"), maxGroupSearchLength).trim();
  const query = search.toLowerCase();
  const tooShort = scope === "discover" && Boolean(search) && !isSearchable(search, maxGroupSearchLength);
  const sort = params.get("sort") === "oldest" ? "oldest" : "";
  const filtered = Boolean(type || query);
  const localFilter = !incoming && scope !== "discover" && (filtered || sort === "oldest");
  const { groups, pagination: serverPagination, loading, error, reload } = useGroups({
    scope,
    page: localFilter ? 1 : page,
    type: localFilter ? "" : type,
    search: localFilter ? "" : query,
    sort: localFilter ? "" : sort,
    allPages: localFilter,
    enabled: !incoming && !tooShort,
  });

  let visibleGroups = groups;
  let pagination = serverPagination;
  if (localFilter && serverPagination) {
    const matches = matchKeywords(query);
    const matching = groups.filter(group =>
      (!type || group.type === type) && matches(group.name || ""),
    );
    if (sort === "oldest") matching.reverse();
    const limit = serverPagination.limit > 0 ? serverPagination.limit : 6;
    const totalPages = Math.ceil(matching.length / limit);
    const currentPage = Math.min(page, Math.max(1, totalPages));
    const start = (currentPage - 1) * limit;
    visibleGroups = matching.slice(start, start + limit);
    pagination = {
      currentPage,
      totalPages,
      hasPrevPage: currentPage > 1,
      hasNextPage: currentPage < totalPages,
    };
  }

  const lastServerPage = serverPagination?.currentPage === page
    ? Math.max(1, serverPagination.totalPages)
    : page;
  useEffect(() => {
    if (incoming || localFilter || page <= lastServerPage) return;
    const next = new URLSearchParams(params);
    next.set("page", String(lastServerPage));
    setParams(next, { replace: true });
  }, [incoming, lastServerPage, localFilter, page, params, setParams]);

  function changeScope(value) {
    if (value === scope) return;
    setParams({ view: value });
  }
  function changePrimaryView(value) {
    if (value === primaryView) return;
    changeScope(value === "requests" ? "incoming" : value);
  }
  function changeFilter(key, value) {
    const next = new URLSearchParams(params);
    next.set("view", scope);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setParams(next, { replace: true });
  }
  function clearFilters() {
    setParams({ view: scope }, { replace: true });
  }
  function changePage(value) {
    const next = new URLSearchParams(params);
    next.set("view", scope);
    next.set("page", String(value));
    setParams(next);
  }

  const content = incoming ? (
    <GroupIncomingRequests onCountChange={setIncomingCount} />
  ) : (
    <>
      <GroupFilters filters={{ search, type, sort }} onChange={changeFilter} scope={scope} />
      {tooShort ? (
        <p role="status" className="text-sm text-muted">Enter at least 2 characters to search groups.</p>
      ) : (
        <>
          <GroupList
            groups={visibleGroups}
            loading={loading}
            error={error}
            scope={scope}
            filtered={filtered}
            search={search}
            onClearFilters={clearFilters}
            onDiscover={() => changeScope("discover")}
            onCreate={onCreate}
            onRetry={reload}
            onChanged={onChanged}
          />
          <GroupPagination pagination={pagination} loading={loading} onChange={changePage} />
        </>
      )}
    </>
  );

  return (
    <section className="min-w-0 space-y-5" aria-label="Browse groups">
      <SectionTabs id={tabsId} label="Study groups" tabs={tabs} value={primaryView} onChange={changePrimaryView} variant="navigation" />
      <div id={`${tabsId}-${primaryView}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${primaryView}-tab`} className="space-y-5">
        {requestsView ? (
          <>
            <SectionTabs id={requestTabsId} label="Group requests" tabs={requestTabs} value={scope} onChange={changeScope} variant="segmented" />
            <div id={`${requestTabsId}-${scope}-panel`} role="tabpanel" aria-labelledby={`${requestTabsId}-${scope}-tab`} className="space-y-5">
              {content}
            </div>
          </>
        ) : content}
      </div>
    </section>
  );
}
