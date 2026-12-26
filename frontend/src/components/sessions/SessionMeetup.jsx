import SessionArrivalStatus from "./SessionArrivalStatus";

export default function SessionMeetup({ meetup, pending = false }) {
  const date = new Date(meetup.meetTime);
  const time = Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      });
  return (
    <section className="space-y-4" aria-labelledby="meetup-title">
      <h3 id="meetup-title" className="mb-4 text-lg font-semibold">
        {pending ? "Proposed meetup" : "Meetup"}
      </h3>
      <dl className="grid gap-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted">Meeting spot</dt>
          <dd className="mt-1 whitespace-pre-wrap wrap-break-word font-medium">
            {meetup.specificSpot}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Meeting time</dt>
          <dd className="mt-1 font-medium">{time}</dd>
        </div>
        {!pending && (
          <>
            <SessionArrivalStatus
              label="Asker status"
              onWay={meetup.asker_on_way}
              arrived={meetup.asker_arrived}
            />
            <SessionArrivalStatus
              label="Helper status"
              onWay={meetup.helper_on_way}
              arrived={meetup.helper_arrived}
            />
          </>
        )}
      </dl>
    </section>
  );
}
