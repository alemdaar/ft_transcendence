import { useContext } from 'react';
import { OTPInputContext } from 'input-otp';

export default function InputOTPSlot({ index }) {
  const { slots } = useContext(OTPInputContext);
  const { char, isActive, hasFakeCaret } = slots[index];

  return (
    <div
      data-otp-slot=""
      data-active={isActive}
      className={`relative flex h-[50px] w-8 items-center justify-center rounded-lg border border-line bg-bg text-2xl font-semibold text-fg sm:w-10 ${isActive ? 'outline-2 -outline-offset-2 outline-highlight' : ''}`}
    >
      {char}
      {hasFakeCaret && !char && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="otp-caret h-5 w-px bg-fg" />
        </span>
      )}
    </div>
  );
}
