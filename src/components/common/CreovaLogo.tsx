import React from 'react';

interface CreovaLogoProps {
  size?: number;
  className?: string;
}

export const CreovaLogo: React.FC<CreovaLogoProps> = ({size = 32, className = ''}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        fill="var(--bg-surface)"
        stroke="var(--border-subtle)"
        strokeWidth="2"
      />
      <circle
        cx="32"
        cy="32"
        r="17"
        stroke="var(--accent)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeDasharray="82 28"
        transform="rotate(-35 32 32)"
      />
      <circle cx="32" cy="32" r="7.5" fill="var(--accent)" />
      <circle cx="42" cy="22" r="3" fill="#FF9BC2" />
    </svg>
  );
};
