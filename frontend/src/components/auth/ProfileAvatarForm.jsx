import { useRef, useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import UserIdentity from "./UserIdentity";

const maxAvatarBytes = 3 * 1024 * 1024;

export default function ProfileAvatarForm({ user, busy, onUpload, onRemove }) {
  const form = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");

  function selectFile(event) {
    const selected = event.target.files[0];
    setFile(null);
    setError("");
    if (!selected) return;
    if (selected.size > maxAvatarBytes) {
      setError("Choose an image of 3 MB or less.");
    } else if (
      !selected.size ||
      (selected.type && !selected.type.startsWith("image/"))
    ) {
      setError("Choose a valid image file.");
    } else {
      setFile(selected);
      return;
    }
    event.target.value = "";
  }

  async function submit(event) {
    event.preventDefault();
    if (!file || busy) return;
    if (await onUpload(file)) {
      form.current?.reset();
      setFile(null);
    }
  }

  return (
    <form
      ref={form}
      onSubmit={submit}
      className="card space-y-4"
      aria-labelledby="profile-photo-title"
    >
      <div className="flex items-center gap-3">
        <UserIdentity user={user} compact />
        <h3 id="profile-photo-title" className="font-semibold">
          Profile photo
        </h3>
      </div>
      <Input
        label="Choose an image"
        type="file"
        accept="image/*"
        aria-describedby="profile-photo-limit"
        disabled={busy}
        error={error}
        onChange={selectFile}
      />
      <p id="profile-photo-limit" className="text-sm text-muted">
        Maximum 3 MB.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!file || busy}>
          Upload photo
        </Button>
        {user.avatarUrl && (
          <Button variant="secondary" onClick={onRemove} disabled={busy}>
            Remove photo
          </Button>
        )}
      </div>
    </form>
  );
}
