import { useEffect, useEffectEvent, useRef } from "react";
import { flushSync } from "react-dom";
import { useDraftCards } from "../api/queries.ts";
import { tagGone } from "../ui/CardForm.tsx";
import { CardsProblem } from "../ui/CardsProblem.tsx";
import { Message } from "../ui/Message.tsx";
import { priorities } from "../ui/priorities.ts";
import { Segments } from "../ui/Segments.tsx";
import { TagField } from "../ui/TagField.tsx";
import type { DraftList, DraftProblem, ListedDraft, TextField } from "../useDrafts.ts";

/** The Drafts side of the Library, for checking cards before they become real ones. */
export function Drafts({ drafts }: { drafts: DraftList }) {
  // Also reloads the drafts when this side opens.
  const query = useDraftCards();
  const list = useRef<HTMLUListElement>(null);
  const leave = useEffectEvent(() => drafts.leave());
  const saveAll = useEffectEvent(() => drafts.saveAll());

  useEffect(() => {
    const saveWhenHidden = () => {
      if (document.hidden) saveAll();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden);
      leave();
    };
  }, []);

  const startDraft = () => {
    // At once, because an iPhone only opens its keyboard during the tap itself.
    const id = flushSync(drafts.start);
    list.current?.scrollTo(0, 0);
    list.current?.querySelector<HTMLElement>(`[data-id="${id}"] textarea`)?.focus();
  };

  if (!query.data) return <CardsProblem query={query} />;

  return (
    <>
      <button
        type="button"
        className="mb-2 h-11 flex-none cursor-pointer self-center px-4 font-semibold text-accent"
        onClick={startDraft}
      >
        New draft
      </button>
      {drafts.list.length > 0 ? (
        <ul
          ref={list}
          aria-label="Drafts"
          className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6 pt-0.5 pb-[110px]"
        >
          {drafts.list.map((draft) => (
            <Draft key={draft.id} draft={draft} drafts={drafts} />
          ))}
        </ul>
      ) : (
        <Message text="No drafts" detail="Drafts wait here until you approve them." />
      )}
      {/* Taps beside the message pass through to the list. */}
      <output className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+44px)] flex justify-center">
        {drafts.discarded !== null && (
          <span
            key={drafts.discarded}
            className="pointer-events-auto flex items-center gap-1.5 rounded-button bg-ink pr-2 pl-5 text-page"
          >
            Discarded
            <button
              type="button"
              className="cursor-pointer p-3 font-semibold underline underline-offset-3 outline-page -outline-offset-4"
              onClick={drafts.undo}
            >
              Undo
            </button>
          </span>
        )}
      </output>
    </>
  );
}

const problems: Record<Exclude<DraftProblem, "save">, string> = {
  tag: tagGone,
  approve: "Can’t approve. Try again.",
  discard: "Can’t discard. Try again.",
};

function Draft({ draft, drafts }: { draft: ListedDraft; drafts: DraftList }) {
  const { id } = draft;
  const { fields, problem, saving, approving } = drafts.viewOf(draft);
  const canApprove = !approving && fields.front.trim() !== "" && fields.back.trim() !== "";

  const textProps = (field: TextField) => ({
    value: fields[field],
    // A new draft starts empty, which isn't a mistake.
    required: !draft.isNew,
    readOnly: approving,
    onFocus: () => drafts.focusText(id, field, fields[field]),
    onChange: (text: string) => drafts.changeText(id, field, text),
    onBlur: () => drafts.leaveText(id, field),
  });

  return (
    <li data-id={id} className="mb-[22px] rounded-[24px] bg-card px-5 pt-[22px] pb-3">
      <DraftText label="Front" className="text-lg leading-[1.3] font-semibold" {...textProps("front")} />
      <div className="mt-2">
        <DraftText label="Back" className="" {...textProps("back")} />
      </div>
      <div className="mt-[18px]">
        <TagField
          tags={fields.tags}
          onChange={(tags) => drafts.choose(id, { tags })}
          saving={approving}
          compact
        />
      </div>
      <Segments
        label="Priority"
        group={`priority-${id}`}
        choices={priorities}
        value={fields.priority}
        onChange={(priority) => {
          if (!approving) drafts.choose(id, { priority });
        }}
        compact
      />
      {problem && (
        <div role="alert" className="mt-3 flex items-center justify-between px-1.5 text-xs text-danger">
          {problem === "save" ? "Can’t save." : problems[problem]}
          {problem === "save" && (
            <button
              type="button"
              aria-disabled={saving}
              className="h-11 cursor-pointer font-semibold text-accent aria-disabled:cursor-default aria-disabled:opacity-60"
              onClick={() => !saving && drafts.save(id)}
            >
              Try again
            </button>
          )}
        </div>
      )}
      <div className="mt-3.5 flex justify-between font-semibold">
        <button
          type="button"
          aria-disabled={approving}
          className="min-h-[46px] cursor-pointer pr-4 pl-1.5 text-danger aria-disabled:cursor-default aria-disabled:opacity-40"
          onClick={() => drafts.discard(id)}
        >
          Discard
        </button>
        <button
          type="button"
          aria-disabled={!canApprove}
          className="min-h-[46px] cursor-pointer pr-1.5 pl-4 text-accent aria-disabled:cursor-default aria-disabled:opacity-40"
          // Leaves the cursor in its field, so the last edits go along with the approval.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => canApprove && drafts.approve(id)}
        >
          Approve
        </button>
      </div>
    </li>
  );
}

interface DraftTextProps {
  label: string;
  className: string;
  value: string;
  /** Whether to say so when it is empty. */
  required: boolean;
  readOnly: boolean;
  onFocus: () => void;
  onChange: (text: string) => void;
  onBlur: () => void;
}

/** Text that turns into a box when tapped. A hidden copy behind it makes it as tall as its text. */
function DraftText({ label, className, value, required, onChange, ...props }: DraftTextProps) {
  const missing = required && value.trim() === "";
  const shared = `col-start-1 row-start-1 min-h-9 px-2 py-[5px] whitespace-pre-wrap wrap-anywhere ${className}`;
  return (
    <>
      <div className="-mx-0.5 grid">
        <span aria-hidden="true" className={`invisible ${shared}`}>
          {`${value} `}
        </span>
        <textarea
          aria-label={label}
          aria-invalid={missing}
          placeholder={label}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`w-full resize-none overflow-hidden rounded-[12px] -outline-offset-2 placeholder:font-normal ${shared}`}
          {...props}
        />
      </div>
      {missing && (
        <p role="alert" className="px-1.5 py-0.5 text-xs text-danger">
          {label} is required
        </p>
      )}
    </>
  );
}
