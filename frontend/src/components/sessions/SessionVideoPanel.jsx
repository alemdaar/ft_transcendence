import { Video } from "lucide-react";
import FutureFeature from "../ui/FutureFeature";

export default function SessionVideoPanel() {
  return (
    <FutureFeature
      icon={Video}
      title="Study face to face, online"
      description="Your video meeting will open here. Session chat is available alongside it."
      actionLabel="Start video meeting"
    />
  );
}
