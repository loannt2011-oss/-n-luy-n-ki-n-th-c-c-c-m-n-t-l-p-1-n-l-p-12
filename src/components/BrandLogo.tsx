import { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

export default function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeClass = SIZE_MAP[size];

  if (imgFailed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center bg-white border border-slate-200 p-1 shrink-0 ${sizeClass} ${className}`}
      >
        <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
          <path d="M32 7L35.2 15.8L44 13L38.2 20L45 25L35.5 23.8L32 32L28.5 23.8L19 25L25.8 20L20 13L28.8 15.8L32 7Z" fill="#EAB308" />
          <path d="M10 22L30 34V54L13 46V32L10 22Z" fill="#0F3C73" />
          <path d="M54 22L34 34V54L51 46V32L54 22Z" fill="#0D7A72" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-white border border-slate-200/90 overflow-hidden shrink-0 ${sizeClass} ${className}`}
    >
      <img
        src="/src/assets/images/trithuc_quest_logo_1796528718141.jpg"
        alt="Logo TriThức Quest"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain scale-110"
      />
    </span>
  );
}
