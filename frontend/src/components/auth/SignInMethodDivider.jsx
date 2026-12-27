export default function SignInMethodDivider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      <span>or</span>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  );
}
