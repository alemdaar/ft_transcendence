import { GroupTypeBadge } from "./GroupBadges";

export default function GroupTypeSelector({ type, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Group type</legend>
      <div className="grid grid-cols-2 gap-3">
        {["general", "team"].map((value) => (
          <label key={value} className="relative cursor-pointer">
            <input
              type="radio"
              name="group-type"
              className="peer sr-only"
              value={value}
              checked={type === value}
              onChange={(event) => onChange(event.target.value)}
            />
            <GroupTypeBadge type={value} className={value === "general" && type !== value ? "radio-option bg-surface" : "radio-option"} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
