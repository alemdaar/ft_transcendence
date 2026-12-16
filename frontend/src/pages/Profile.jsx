import { useRef, useState } from "react";
import ProfileAvatarForm from "../components/auth/ProfileAvatarForm";
import ProfileDetailsForm from "../components/auth/ProfileDetailsForm";
import useAuth from "../hooks/useAuth";
import { updateProfile, uploadAvatar } from "../services/auth";

export default function Profile() {
  const { user, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const saving = useRef(false);

  async function save(action, successMessage) {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { user: updatedUser } = await action();
      if (String(updatedUser?.id) !== String(user.id)) {
        throw new Error(
          "Could not load the updated profile. Refresh to check your changes.",
        );
      }
      updateUser(updatedUser);
      setNotice(successMessage);
      return true;
    } catch (error) {
      const message =
        error.status === 429
          ? "Too many attempts. " +
            (error.retryAfter
              ? `Try again in ${Math.ceil(error.retryAfter)} seconds.`
              : "Wait and try again later.")
          : error.message;
      setError(message);
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h2 className="text-2xl font-bold">Edit profile</h2>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-success-line bg-selected p-3 text-sm text-success"
        >
          {notice}
        </p>
      )}
      <ProfileAvatarForm
        user={user}
        busy={busy}
        onUpload={(file) =>
          save(() => uploadAvatar(file), "Profile photo updated.")
        }
        onRemove={() =>
          save(
            () => updateProfile({ avatarUrl: null }),
            "Profile photo removed.",
          )
        }
      />
      <ProfileDetailsForm
        key={JSON.stringify([user.id, user.displayname, user.location])}
        user={user}
        busy={busy}
        onSave={(fields) => save(() => updateProfile(fields), "Profile saved.")}
      />
    </div>
  );
}
