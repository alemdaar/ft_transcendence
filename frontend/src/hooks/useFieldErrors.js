import { useState } from "react";

export default function useFieldErrors(errors) {
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);

  function onBlur(event) {
    if (!event.target.value && !event.target.validity?.badInput) return;
    // Inserting an error on pointer-down can move a button before its click.
    if (event.relatedTarget?.closest?.("button, a") || event.target.closest("dialog:not([open])")) return;
    const name = event.target.name;
    if (Object.hasOwn(errors, name)) {
      setTouched(previous => ({ ...previous, [name]: true }));
    }
  }

  function validate(form) {
    const first = Object.keys(errors).find(name => errors[name]);
    if (!first) return true;
    setSubmitted(true);
    form.elements.namedItem(first)?.focus();
    return false;
  }

  function reset() {
    setTouched({});
    setSubmitted(false);
  }

  return {
    onBlur,
    validate,
    reset,
    errorFor: name => submitted || touched[name] ? errors[name] : "",
  };
}
