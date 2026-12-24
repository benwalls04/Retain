import type { ReactNode } from "react";

/** The app's frame: full height, clear of the notch and home bar, and centered on a wide screen. */
export function Column({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex h-dvh max-w-[430px] flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {children}
    </div>
  );
}
