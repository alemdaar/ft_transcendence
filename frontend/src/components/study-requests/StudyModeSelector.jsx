import { StudyRequestModeBadge } from "./StudyRequestBadges";

export default function StudyModeSelector({ mode, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Study mode</legend>
      <div className="grid grid-cols-2 gap-3">
        {["online", "insite"].map((value) => (
          <label key={value} className="relative cursor-pointer">
            <input
              className="peer sr-only"
              type="radio"
              name="mode"
              value={value}
              checked={value === mode}
              onChange={(e) => onChange(e.target.value)}
            />
            <StudyRequestModeBadge mode={value} className="radio-option" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
