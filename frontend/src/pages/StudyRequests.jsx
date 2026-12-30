import { useSearchParams } from "react-router-dom";
import { FileText, HandHelping, Radio } from "lucide-react";
import MyRequestActivity from "../components/study-requests/MyRequestActivity";
import SectionTabs from "../components/ui/SectionTabs";
import { useId, useState } from "react";
import useStudyRequests from "../hooks/useStudyRequests";
import StudyRequestsHeader from "../components/study-requests/StudyRequestsHeader";
import StudyRequestFeed from "../components/study-requests/StudyRequestFeed";
import CreateStudyRequestModal from "../components/study-requests/CreateStudyRequestModal";

export default function StudyRequests() {
  const [params, setParams] = useSearchParams();
  const tabsId = useId();
  const tab = params.get("tab") !== "activity" ? "feed"
    : params.get("scope") === "iclaimed" ? "iclaimed" : "mine";
  const [savedStatuses, setSavedStatuses] = useState({});
  const [activityRevision, setActivityRevision] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const { requests, loading, error, reload, removeRequest } = useStudyRequests(tab === "feed");
  const tabs = [
    { value: "feed", label: "Live Feed", icon: Radio },
    { value: "mine", label: "My Requests", icon: FileText },
    { value: "iclaimed", label: "My Claims", icon: HandHelping },
  ];

  function setTab(value) {
    if (value === tab) return;
    const next = new URLSearchParams(params);
    if (tab !== "feed") {
      setSavedStatuses(previous => ({ ...previous, [tab]: params.get("status") }));
    }
    next.delete("tab");
    next.delete("scope");
    next.delete("status");
    if (value !== "feed") {
      next.set("tab", "activity");
      if (value === "iclaimed") next.set("scope", value);
      if (savedStatuses[value]) next.set("status", savedStatuses[value]);
    }
    setParams(next);
  }

  return (
    <div className="min-w-0 space-y-4 md:space-y-5">
      <StudyRequestsHeader onPostRequest={() => setShowForm(true)} />
      <SectionTabs id={tabsId} label="Study request views" tabs={tabs} value={tab} onChange={setTab} variant="navigation" className="md:[--tab-width:9.5rem]" />
      <div id={`${tabsId}-${tab}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}-tab`}>
        {tab === "feed" ? (
          <StudyRequestFeed
            requests={requests}
            loading={loading}
            error={error}
            onRetry={reload}
            onClaimed={removeRequest}
          />
        ) : (
          <MyRequestActivity key={`${tab}-${activityRevision}`} scope={tab} />
        )}
      </div>
      <CreateStudyRequestModal
        open={showForm}
        onClose={() => setShowForm(false)}
        onCreated={() => {
          setActivityRevision((value) => value + 1);
          const next = new URLSearchParams(params);
          if (tab === "iclaimed") {
            setSavedStatuses(previous => ({ ...previous, iclaimed: params.get("status") }));
          }
          next.set("tab", "activity");
          next.set("status", "open");
          next.delete("search");
          next.delete("campus");
          next.delete("scope");
          setParams(next, { replace: true });
        }}
      />
    </div>
  );
}
