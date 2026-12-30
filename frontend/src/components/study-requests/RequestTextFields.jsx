import Input from "../ui/Input";
import { minDescriptionLength } from "../../utils/requestText";
import { contentLength } from "../../utils/textInput";

export default function RequestTextFields({ topic, setTopic, description, setDescription, errorFor, editing = false, children }) {
  const id = editing ? "edit-description" : "description";
  const error = errorFor("description");
  const count = contentLength(description);
  const belowMinimum = count < minDescriptionLength && (error || description.length > 0);
  return (
    <>
      <Input
        label="Topic"
        id={editing ? "edit-topic" : "topic"}
        name="topic"
        error={errorFor("topic")}
        type="text"
        dir="auto"
        placeholder="e.g. React hooks or C pointers"
        value={topic}
        onChange={event => setTopic(event.target.value)}
        minLength={5}
        maxLength={100}
        required
        autoFocus
      />
      {children}
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium">Description</label>
        <textarea
          id={id}
          name="description"
          dir="auto"
          className="input min-h-32 resize-y"
          placeholder="What have you tried, and where are you stuck?"
          value={description}
          onChange={event => setDescription(event.target.value)}
          minLength={minDescriptionLength}
          maxLength={255}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error ${id}-count` : `${id}-count`}
        />
        <div className="flex items-start justify-end gap-2">
          {error && (
            <p id={`${id}-error`} role="alert" className="me-auto text-sm text-danger">{error}</p>
          )}
          <p id={`${id}-count`} className="shrink-0 text-xs text-muted">
            {belowMinimum ? count + "/" + minDescriptionLength + " min" : description.length + "/255"}
          </p>
        </div>
      </div>
    </>
  );
}
