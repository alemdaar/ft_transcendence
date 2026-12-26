import { useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";

export default function ProfileDetailsForm({ user, busy, onSave }) {
  const [displayname, setDisplayName] = useState(user.displayname ?? "");
  const [location, setLocation] = useState(user.location ?? "");
  const fields = {};
  const name = displayname.trim();
  const place = location.trim();
  if (name !== (user.displayname ?? "")) fields.displayname = name;
  if (place !== (user.location ?? "")) fields.location = place || null;

  function submit(event) {
    event.preventDefault();
    if (!Object.keys(fields).length || fields.displayname === "") return;
    onSave(fields);
  }

  return (
    <form
      className="card space-y-4"
      onSubmit={submit}
      aria-labelledby="profile-details-title"
    >
      <h3 id="profile-details-title" className="font-semibold">
        Profile details
      </h3>
      <Input
        label="Display name"
        autoComplete="nickname"
        placeholder={user.username}
        maxLength={80}
        disabled={busy}
        value={displayname}
        error={fields.displayname === "" ? "Enter a display name." : ""}
        onChange={(event) => setDisplayName(event.target.value)}
      />
      <Input
        label="Location"
        maxLength={80}
        disabled={busy}
        value={location}
        onChange={(event) => setLocation(event.target.value)}
      />
      <Button
        type="submit"
        disabled={
          busy || !Object.keys(fields).length || fields.displayname === ""
        }
      >
        Save details
      </Button>
    </form>
  );
}
