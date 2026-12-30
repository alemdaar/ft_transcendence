import { useRef, useState } from "react";
import useFieldErrors from "./useFieldErrors";

export default function useFormSubmit(errors, save, disabled = false) {
  const { errorFor, onBlur, validate, reset } = useFieldErrors(errors);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  async function onSubmit(event) {
    event.preventDefault();
    if (pending.current || disabled || !validate(event.currentTarget)) return;
    pending.current = true;
    setError("");
    setLoading(true);
    try {
      await save();
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your changes.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  function clearError() {
    setError("");
  }

  return {
    loading, error, errorFor,
    formProps: { noValidate: true, onBlur, onSubmit, onChange: clearError, "aria-busy": loading },
    clearErrors() {
      clearError();
      reset();
    },
  };
}
