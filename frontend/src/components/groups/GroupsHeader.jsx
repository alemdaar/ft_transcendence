import { Plus } from "lucide-react";
import Button from "../ui/Button";

export default function GroupsHeader({ onCreate }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h1 className="min-w-0 text-3xl font-bold tracking-tight sm:text-4xl">Study Groups</h1>
      <Button onClick={onCreate} aria-label="Create Group" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-5">
        <Plus size={18} aria-hidden="true" />
        <span className="hidden sm:inline">Create Group</span>
      </Button>
    </div>
  );
}
