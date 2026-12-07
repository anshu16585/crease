import Image from "next/image";

function initials(name: string | null): string {
  if (!name) return "?";
  const parts = name.split(/\s+/).filter(Boolean);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, url }: { name: string | null; url: string | null }) {
  if (url) {
    return <Image src={url} alt="" width={44} height={44} className="size-11 rounded-full object-cover" />;
  }
  return (
    <span
      aria-hidden
      className="flex size-11 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
    >
      {initials(name)}
    </span>
  );
}
