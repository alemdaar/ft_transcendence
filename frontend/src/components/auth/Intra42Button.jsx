import { ArrowUpRight } from "lucide-react";
import SignInMethodDivider from './SignInMethodDivider';

export default function Intra42Button({ dividerPosition = 'before' }) {
  return (
    <div className="mt-6 space-y-4">
      {dividerPosition === 'before' && <SignInMethodDivider />}
      <a
        href="/auth/42"
        onClick={() => sessionStorage.setItem("studypeer-login-method", "42")}
        className="btn-secondary w-full"
      >
        Continue with 42 <ArrowUpRight size={16} />
      </a>
      {dividerPosition === 'after' && <SignInMethodDivider />}
    </div>
  );
}
