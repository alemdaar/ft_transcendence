import { useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import { cleanText } from "../../utils/textInput";

export default function ProfileDetailsForm({ user, busy, onSave }) {
  const [displayname, setDisplayName] = useState(user.displayname ?? "");
  const name = cleanText(displayname);
  const original = user.displayname ?? "";
  const canSave = !busy && Boolean(name) && name !== cleanText(original);

  function submit(event) {
    event.preventDefault();
    if (canSave) onSave({ displayname: name });
  }

  return (
    <form
      className="card space-y-4 p-4 shadow-none lg:p-6"
      onSubmit={submit}
      aria-labelledby="profile-details-title"
    >
      <h2 id="profile-details-title" className="text-xl font-bold tracking-tight sm:text-2xl">
        Profile details
      </h2>
      <Input
        label="Display name"
        name="displayname"
        dir="auto"
        autoComplete="nickname"
        placeholder={user.username}
        maxLength={80}
        disabled={busy}
        value={displayname}
        error={displayname !== original && !name ? "Enter a display name." : ""}
        onChange={(event) => setDisplayName(event.target.value)}
      />
      <Button type="submit" disabled={!canSave}>
        Save details
      </Button>
    </form>
  );
}
