import { REGEXP_ONLY_DIGITS } from 'input-otp';
import InputOTP from '../ui/InputOTP';
import InputOTPGroup from '../ui/InputOTPGroup';
import InputOTPSeparator from '../ui/InputOTPSeparator';
import InputOTPSlot from '../ui/InputOTPSlot';

export default function VerificationCodeInput({ value, onChange, disabled, invalid }) {
  return (
    <div>
      <label htmlFor="verification-code" className="sr-only">
        Verification code
      </label>
      <InputOTP
        id="verification-code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={REGEXP_ONLY_DIGITS}
        maxLength={6}
        value={value}
        onChange={onChange}
        disabled={disabled}
        required
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? 'verification-error' : undefined}
        pasteTransformer={text => text.replace(/[\s-]/g, '')}
        containerClassName="justify-center py-2"
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}
