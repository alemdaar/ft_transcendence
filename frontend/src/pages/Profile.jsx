import { useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import ChangePasswordForm from "../components/auth/ChangePasswordForm";
import ProfileAvatarForm from "../components/auth/ProfileAvatarForm";
import ProfileDetailsForm from "../components/auth/ProfileDetailsForm";
import ProfileProgress from "../components/auth/ProfileProgress";
import SuccessNotice from "../components/ui/SuccessNotice";
import useAuth from "../hooks/useAuth";
import { updateProfile, uploadAvatar } from "../services/auth";

export default function Profile() {
  const { user, updateUser } = useAuth();
  const { headerControls, studyProgress } = useOutletContext();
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
    <div className="space-y-5 sm:space-y-6">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-[36px]">Edit profile</h1>
        {headerControls}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger-line bg-danger-soft p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {notice && (
        <SuccessNotice message={notice} onDismiss={() => setNotice("")} />
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-6">
        <div className="min-w-0 space-y-5 sm:space-y-6">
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
            key={JSON.stringify([user.id, user.displayname])}
            user={user}
            busy={busy}
            onSave={(fields) => save(() => updateProfile(fields), "Profile saved.")}
          />
          <ChangePasswordForm key={user.id} />
        </div>
        <ProfileProgress {...studyProgress} dashboard />
      </div>
    </div>
  );
}
