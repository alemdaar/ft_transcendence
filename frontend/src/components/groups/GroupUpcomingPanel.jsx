import { Megaphone, MessageSquare, FolderOpen } from "lucide-react";
import FutureFeature from "../ui/FutureFeature";

const features = {
  announcements: {
    icon: Megaphone,
    title: "Group announcements",
    description: "Important updates from your group will appear here.",
    actionLabel: "Post announcement",
  },
  chat: {
    icon: MessageSquare,
    title: "Group chat",
    description: "A shared conversation for your study group.",
    actionLabel: "Send a message",
  },
  resources: {
    icon: FolderOpen,
    title: "Shared resources",
    description:
      "Keep useful links, documents, and study materials in one place.",
    actionLabel: "Add resource",
  },
};

export default function GroupUpcomingPanel({ feature }) {
  return <FutureFeature {...features[feature]} />;
}
