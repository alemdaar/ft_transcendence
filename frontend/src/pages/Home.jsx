import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import HomeOverview from "../components/layout/HomeOverview";
import HomePartnerHero from "../components/layout/HomePartnerHero";
import CreateStudyRequestModal from "../components/study-requests/CreateStudyRequestModal";
import Button from "../components/ui/Button";

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { headerControls, studyProgress, homeOverview } = useOutletContext();
  const [showForm, setShowForm] = useState(false);

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-[36px]">Home</h1>
        <div className="flex shrink-0 items-center gap-3">
          {headerControls}
          <Button aria-label="Post request" className="min-h-11 shrink-0 px-3 sm:px-5" onClick={() => setShowForm(true)}>
            <Plus size={19} aria-hidden="true" />
            <span>Post request</span>
          </Button>
        </div>
      </div>
      <HomePartnerHero />
      <HomeOverview key={user.id} userId={user.id} overview={homeOverview} studyProgress={studyProgress} />
      <CreateStudyRequestModal
        open={showForm}
        onClose={() => setShowForm(false)}
        onCreated={() => navigate("/study-request?tab=activity&status=open")}
      />
    </div>
  );
}
