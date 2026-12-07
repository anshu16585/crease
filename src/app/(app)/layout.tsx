import { TabBar } from "./tab-bar";

/** Team screens: content above a bottom tab bar (product doc, Look and feel). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="pb-24">{children}</div>
      <TabBar />
    </>
  );
}
