import { useRef, useState } from "react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import UserIdentity from "./UserIdentity";
import { avatarError, avatarTypes } from "../../utils/accountInput";

export default function ProfileAvatarForm({ user, busy, onUpload, onRemove }) {
  const form = useRef(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  async function selectFile(event) {
    const input = event.target;
    const selected = input.files[0];
    setFile(null);
    setError("");
    if (!selected) return;
    setChecking(true);
    const problem = await avatarError(selected);
    setChecking(false);
    if (problem) {
      setError(problem);
      input.value = "";
    } else {
      setFile(selected);
    }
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
      className="card space-y-4 p-4 shadow-none lg:p-6"
      aria-labelledby="profile-photo-title"
    >
      <div className="flex items-center gap-3">
        <UserIdentity user={user} compact />
        <h2 id="profile-photo-title" className="text-xl font-bold tracking-tight sm:text-2xl">
          Profile photo
        </h2>
      </div>
      <Input
        label="Choose an image"
        type="file"
        accept={avatarTypes.join(",")}
        aria-describedby="profile-photo-limit"
        disabled={busy || checking}
        error={error}
        onChange={selectFile}
      />
      <p id="profile-photo-limit" className="text-sm text-muted">
        JPEG, PNG, or WebP. Maximum 3 MB and 20 megapixels.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!file || busy}>
          {checking ? "Checking image…" : "Upload photo"}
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
