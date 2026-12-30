import hideIcon from "../../assets/hide.svg";
import showIcon from "../../assets/show.svg";

export default function PasswordToggle({ inputId, visible, onChange, disabled, confirm = false }) {
  const label = confirm ? "confirm password" : "password";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${visible ? "Hide" : "Show"} ${label}`}
      aria-controls={inputId}
      aria-pressed={visible}
      onClick={() => onChange(!visible)}
      className={`z-10 col-start-1 ${confirm ? "row-start-2" : "row-start-1"} mb-2 me-3 self-end justify-self-end rounded-lg p-1 text-muted transition hover:bg-soft`}
    >
      <img
        src={visible ? hideIcon : showIcon}
        alt=""
        className="h-5 w-5 opacity-70 hover:opacity-100 dark:brightness-0 dark:invert dark:opacity-90"
      />
    </button>
  );
}
