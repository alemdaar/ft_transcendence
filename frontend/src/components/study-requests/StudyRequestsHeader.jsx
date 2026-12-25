import { Plus } from "lucide-react";
import Button from "../ui/Button";

export default function StudyRequestsHeader({ onPostRequest }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <h2 className="text-2xl font-bold tracking-tight">Study Requests</h2>
      <Button onClick={onPostRequest}>
        <Plus size={18} />
        Post Request
      </Button>
    </div>
  );
}
