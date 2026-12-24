interface MessageProps {
  text: string;
  /** The button under the text, if any. */
  action?: { label: string; onClick: () => void; disabled?: boolean };
}

/** A short message that fills an otherwise empty screen. */
export function Message({ text, action }: MessageProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[22px] pb-[70px] text-2xl font-medium">
      {text}
      {action && (
        <button
          type="button"
          className="btn px-[38px] text-base disabled:opacity-60"
          disabled={action.disabled}
          // The rest of a double click could press the button of the message that comes next.
          onClick={(event) => {
            if (event.detail <= 1) action.onClick();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
