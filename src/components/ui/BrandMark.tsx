import { useState } from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
}

const ICON_SRC = '/src/assets/images/cuyara_app_icon_1797632120435.jpg';

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  const [failed, setFailed] = useState(false);
  const dim =
    size === 'sm' ? 'h-8 w-8 rounded-lg text-xs' : size === 'lg' ? 'h-12 w-12 rounded-xl text-base' : 'h-9 w-9 rounded-xl text-sm';

  if (failed) {
    return (
      <div
        className={`${dim} shrink-0 flex items-center justify-center bg-gradient-to-br from-[#0C4A6E] to-[#0284C7] font-display font-bold text-white`}
        aria-hidden="true"
      >
        C
      </div>
    );
  }

  return (
    <img
      src={ICON_SRC}
      alt="CUYARA Bot Manager logo"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} shrink-0 object-cover border border-slate-200/70 dark:border-slate-700/70`}
    />
  );
}
