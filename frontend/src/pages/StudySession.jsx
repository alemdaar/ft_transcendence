import StudyDemoControls from "../mocks/study-request/StudyDemoControls";
import StudyTestTokenControls from "../mocks/study-token/StudyTestTokenControls";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import useStudySession from "../hooks/useStudySession";
import SessionRequestInfo from "../components/sessions/SessionRequestInfo";
import SessionParticipants from "../components/sessions/SessionParticipants";
import SessionMeetup from "../components/sessions/SessionMeetup";
import Button from "../components/ui/Button";
import SessionActions from "../components/sessions/SessionActions";
import SessionMessages from "../components/sessions/SessionMessages";
import useStudyUserId from "../hooks/useStudyUserId";
import { sessionPermissions } from "../utils/sessionPermissions";
import SessionVideoPanel from "../components/sessions/SessionVideoPanel";
import SessionProposal from "../components/sessions/SessionProposal";

export default function StudySession() {
  const { id } = useParams();
  const { data, loading, error, reload, updateRequest } = useStudySession(id);
  const userId = useStudyUserId();
  const proposalPending =
    data?.succes.mode === "insite" &&
    data.succes.status === "pending" &&
    Boolean(data.succes.meetup);
  return (
    <div className="space-y-7">
      <StudyDemoControls />
      <StudyTestTokenControls />
      <Link
        to="/study-request?tab=activity"
        className="inline-flex items-center gap-2 text-sm text-muted hover:text-fg"
      >
        <ArrowLeft size={18} />
        Back to My Activity
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Session Hub</h2>
        <Button variant="secondary" onClick={reload} disabled={loading}>
          Refresh session
        </Button>
      </div>
      {loading && (
        <p role="status" className="py-12 text-center text-muted">
          Loading session…
        </p>
      )}
      {error && (
        <div role="alert">
          <p className="mb-4 text-danger">{error}</p>
          <Button onClick={reload}>Try again</Button>
        </div>
      )}
      {data && (
        <>
          <SessionRequestInfo request={data.succes} />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-6">
              {data.succes.mode === "online" && <SessionVideoPanel />}
              {proposalPending ? (
                <SessionProposal
                  request={data.succes}
                  profiles={data.profiles}
                  userId={userId}
                  onUpdated={updateRequest}
                />
              ) : (
                <>
                  {data.succes.mode === "insite" && data.succes.meetup && (
                    <div className="card">
                      <SessionMeetup meetup={data.succes.meetup} />
                    </div>
                  )}
                  <div className="card">
                    <h3 className="mb-4 font-semibold">Session controls</h3>
                    <SessionActions
                      key={"actions-" + id}
                      request={data.succes}
                      userId={userId}
                      onUpdated={updateRequest}
                    />
                  </div>
                </>
              )}
            </div>
            <aside
              className="order-first min-w-0 space-y-6 xl:order-last"
              aria-label="Participants and chat"
            >
              <div className="card">
                <SessionParticipants profiles={data.profiles} compact />
              </div>
              {sessionPermissions(data.succes, userId).canChat && (
                <SessionMessages
                  key={"messages-" + id}
                  request={data.succes}
                  profiles={data.profiles}
                  userId={userId}
                />
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
