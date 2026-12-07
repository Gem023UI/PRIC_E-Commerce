import { initialsOf } from "@/lib/rider";
import { cn } from "@/lib/utils";

export function RiderAvatar({
  name,
  image,
  size = 40,
  className,
}: {
  name: string;
  image?: string | null;
  size?: number;
  className?: string;
}) {
  const box = { width: size, height: size } as const;
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image}
      alt=""
      style={box}
      className={cn("shrink-0 rounded-full border border-[#c8933a]/60 object-cover", className)}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ ...box, fontSize: size * 0.38 }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-[#c8933a]/60 bg-[#1a1409] font-bold text-[#f4d587]",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

export default RiderAvatar;