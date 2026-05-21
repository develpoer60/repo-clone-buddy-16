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
    <path
      d="M3.2 6.8 Q3 6 3.8 6 L20.2 6 Q21 6 20.8 6.8 L12.9 20.4 Q12 21.9 11.1 20.4 Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 14 L16.5 8.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 14 L12 20.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default InstagramShareIcon;
