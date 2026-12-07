import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ScreenMessage } from "./screen-message";

/** §6: the database is paused or unreachable. No automatic retry. */
export function Unavailable({ retryHref }: { retryHref: string }) {
  return (
    <ScreenMessage title="Crease is unavailable">
      <p className="text-muted-foreground">We couldn&apos;t reach the team&apos;s data. Try again in a minute.</p>
      <Link href={retryHref} className={buttonVariants()}>
        Try again
      </Link>
    </ScreenMessage>
  );
}
