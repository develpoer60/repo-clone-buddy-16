import { SVGProps } from "react";

/**
 * Instagram-style share icon (paper-plane outline) sourced from uxwing.com.
 * Uses currentColor so it inherits text color via Tailwind.
 */
const InstagramShareIcon = ({
  size = 24,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    aria-hidden="true"
    {...props}
  >
    {/* Outer rounded downward triangle */}
    <path
      d="M4 7.5 L20 7.5 L13 20 Q12 21.5 11 20 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Inner arrow: from top-right edge down to apex */}
    <path
      d="M17 8.5 L12 14.5 L12 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default InstagramShareIcon;
