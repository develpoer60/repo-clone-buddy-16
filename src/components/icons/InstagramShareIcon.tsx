import { SVGProps } from "react";
import dmIcon from "@/assets/dm-icon.png";

/**
 * Instagram DM/share icon — uses the uploaded raster asset directly as a
 * CSS mask so it inherits text color via `currentColor`.
 */
const InstagramShareIcon = ({
  size = 24,
  className,
  style,
  ...props
}: Omit<SVGProps<SVGSVGElement>, "style"> & {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) => (
  <span
    aria-hidden="true"
    className={className}
    style={{
      display: "inline-block",
      width: size,
      height: size,
      backgroundColor: "currentColor",
      WebkitMaskImage: `url(${dmIcon})`,
      maskImage: `url(${dmIcon})`,
      WebkitMaskRepeat: "no-repeat",
      maskRepeat: "no-repeat",
      WebkitMaskPosition: "center",
      maskPosition: "center",
      WebkitMaskSize: "contain",
      maskSize: "contain",
      ...style,
    }}
  />
);

export default InstagramShareIcon;
