import { useState } from 'react';
import { getInitials } from '../utils/format';

interface AvatarProps {
  src?: string;
  firstName?: string;
  lastName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizeMap = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
  xl: 'w-16 h-16 text-lg',
};

export function Avatar({ src, firstName, lastName, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const label = `${firstName ?? ''} ${lastName ?? ''}`.trim() || 'Employee';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={label}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeMap[size]} rounded-full object-cover border border-line shrink-0 bg-brand-soft`}
      />
    );
  }

  return (
    <div
      aria-label={label}
      className={`${sizeMap[size]} rounded-full bg-brand-soft text-brand font-display font-semibold flex items-center justify-center border border-line shrink-0 select-none`}
    >
      {getInitials(firstName, lastName)}
    </div>
  );
}
