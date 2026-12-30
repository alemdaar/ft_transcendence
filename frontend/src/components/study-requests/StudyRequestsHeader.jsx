import { Plus } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import Button from "../ui/Button";

export default function StudyRequestsHeader({ onPostRequest }) {
  const { headerControls } = useOutletContext() ?? {};
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <h1 className="min-w-0 text-2xl font-bold tracking-tight sm:text-[30px]">Study Requests</h1>
      <div className="flex shrink-0 items-center gap-2.5">
        {headerControls}
        <Button onClick={onPostRequest} aria-label="Post Request" className="h-11 w-11 shrink-0 p-0 sm:w-auto sm:px-5">
          <Plus size={18} aria-hidden="true" />
          <span className="hidden sm:inline">Post Request</span>
        </Button>
      </div>
    </div>
  );
}
