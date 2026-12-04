import SessionParticipant from "./SessionParticipant";

export default function SessionParticipants({ profiles, compact = false }) {
  return (
    <section className="space-y-4" aria-labelledby="participants-title">
      <h3 id="participants-title" className="mb-4 text-lg font-semibold">
        Participants
      </h3>
      <dl className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
        <SessionParticipant label="Asker" profile={profiles?.asker} />
        <SessionParticipant label="Helper" profile={profiles?.helper} />
      </dl>
    </section>
  );
}
