import {
  Users,
  MessageSquare,
  FolderOpen,
  Megaphone,
  UserPlus,
} from "lucide-react";
import SectionTabs from "../ui/SectionTabs";

export default function GroupWorkspaceTabs({
  id,
  value,
  onChange,
  memberCount,
  showRequests,
}) {
  const tabs = [
    {
      value: "announcements",
      label: "Announcements",
      icon: Megaphone,
      soon: true,
    },
    { value: "chat", label: "Chat", icon: MessageSquare, soon: true },
    { value: "resources", label: "Resources", icon: FolderOpen, soon: true },
    { value: "members", label: "Members", icon: Users, count: memberCount },
  ];
  if (showRequests)
    tabs.push({ value: "requests", label: "Join requests", icon: UserPlus });
  return (
    <SectionTabs
      id={id}
      label="Group workspace"
      tabs={tabs}
      value={value}
      onChange={onChange}
    />
  );
}
