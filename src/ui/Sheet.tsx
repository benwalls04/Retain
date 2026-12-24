import { useLayoutEffect, useRef, type ReactNode } from "react";

interface SheetProps {
  label: string;
  /** Called for Escape and for a tap outside the sheet. */
  onClose: () => void;
  children: ReactNode;
}

/** A panel over the bottom of the screen. Open for as long as it is rendered. */
export function Sheet({ label, onClose, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Otherwise the first button gets the focus, which could be Delete.
    element.focus();
    // Closing, rather than only removing it, gives the focus back to where it was.
    return () => element.close();
  }, []);

  return (
    // Escape is the keyboard's way to close it.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={label}
      onCancel={onClose}
      onClick={(event) => {
        // The content fills the dialog, so only the backdrop counts as the dialog itself.
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[88dvh] w-full max-w-[430px] flex-col rounded-t-sheet bg-page text-ink outline-none backdrop:bg-[#0009] open:flex"
    >
      <div className="flex min-h-0 flex-col px-6 pt-7 pb-[42px]">{children}</div>
    </dialog>
  );
}
