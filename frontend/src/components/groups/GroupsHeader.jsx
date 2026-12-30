import { Plus } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import Button from "../ui/Button";

export default function GroupsHeader({ onCreate }) {
  const { headerControls } = useOutletContext() ?? {};
  return (
    <div className="flex items-center justify-between gap-3">
      <h1 className="min-w-0 text-2xl font-bold tracking-tight sm:text-[30px]">Study Groups</h1>
      <div className="flex shrink-0 items-center gap-2.5">
        {headerControls}
        <Button onClick={onCreate} aria-label="Create Group" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-5">
          <Plus size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Create Group</span>
        </Button>
      </div>
    </div>
  );
}
