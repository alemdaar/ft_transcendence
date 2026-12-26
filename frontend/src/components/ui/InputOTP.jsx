import { OTPInput } from 'input-otp';

export default function InputOTP({ containerClassName = '', className = '', ...props }) {
  return (
    <OTPInput
      containerClassName={`flex items-center gap-1.5 has-disabled:opacity-50 ${containerClassName}`}
      className={`disabled:cursor-not-allowed ${className}`}
      {...props}
    />
  );
}
