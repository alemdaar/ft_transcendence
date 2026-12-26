import { Inbox, UsersRound } from "lucide-react";
import SectionTabs from "../ui/SectionTabs";
import GroupMoreMenu, { GroupUpcomingTabs } from "./GroupMoreMenu";

export default function GroupWorkspaceTabs({
  id,
  value,
  onChange,
  showRequests,
  requestCount,
}) {
  const tabs = [{ value: "members", label: "Members", icon: UsersRound }];
  if (showRequests) {
    tabs.push({ value: "requests", label: "Join requests", mobileLabel: "Requests", icon: Inbox, count: requestCount });
  }

  return (
    <div className={`grid border-t border-line px-2 md:flex md:flex-wrap md:px-4 ${showRequests ? "grid-cols-3" : "grid-cols-2"}`}>
      <div className={showRequests ? "col-span-2 min-w-0" : "min-w-0"}>
        <SectionTabs
          id={id}
          label="Group workspace"
          tabs={tabs}
          value={value}
          onChange={onChange}
          variant="navigation"
          desktopAfterFirst={<GroupUpcomingTabs />}
          className="border-b-0 md:[--tab-width:8.5rem]"
        />
      </div>
      <GroupMoreMenu />
    </div>
  );
}
