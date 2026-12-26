interface MessageProps {
  text: string;
  /** A smaller line under the text, if any. */
  detail?: string;
  /** The button under the text, if any. */
  action?: { label: string; onClick: () => void; disabled?: boolean };
}

/** A short message that fills an otherwise empty screen. */
export function Message({ text, detail, action }: MessageProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[22px] pb-[70px] text-2xl font-medium">
      {detail ? (
        <div className="flex flex-col items-center gap-1.5 text-center">
          {text}
          <p className="max-w-[270px] text-base font-normal text-muted">{detail}</p>
        </div>
      ) : (
        text
      )}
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
