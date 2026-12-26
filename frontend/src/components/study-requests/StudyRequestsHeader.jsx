import { Plus } from "lucide-react";
import Button from "../ui/Button";

export default function StudyRequestsHeader({ onPostRequest }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <h2 className="min-w-0 text-2xl font-bold tracking-tight sm:text-3xl">Study Requests</h2>
      <Button onClick={onPostRequest} aria-label="Post Request" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-5">
        <Plus size={18} aria-hidden="true" />
        <span className="hidden sm:inline">Post Request</span>
      </Button>
    </div>
  );
}
