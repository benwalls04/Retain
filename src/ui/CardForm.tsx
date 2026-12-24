import type { KeyboardEvent, ReactNode, Ref, SubmitEvent } from "react";
import type { Priority } from "../../shared/cards.ts";
import { useCards } from "../api/queries.ts";
import { finishTags } from "../tags.ts";
import { Column } from "./Column.tsx";
import { Icon } from "./Icon.tsx";
import { TagField } from "./TagField.tsx";

/** What the form holds while the user edits a card. */
export interface CardFields {
  front: string;
  back: string;
  priority: Priority;
  tags: string[];
  /** Text in the tag field that narrows the list of tags. Saving adds it only if it is a tag. */
  typedTag: string;
}

const priorities: { value: Priority; name: string }[] = [
  { value: "low", name: "Low" },
  { value: "medium", name: "Medium" },
  { value: "high", name: "High" },
];

interface CardFormProps {
  title: string;
  fields: CardFields;
  onChange: (fields: CardFields) => void;
  /** Called only when front and back are filled in, with a tag typed in full already added. */
  onSave: (fields: CardFields) => void;
  onClose: () => void;
  saving: boolean;
  /** Shown between the close and save buttons. */
  message?: ReactNode;
  frontRef?: Ref<HTMLTextAreaElement>;
  /** Shown below the priority. `finish` gives the fields as `onSave` would get them. */
  children?: (form: { canSave: boolean; finish: () => CardFields }) => ReactNode;
}

/** The whole screen for adding or editing a card. */
export function CardForm(props: CardFormProps) {
  const { title, fields, onChange, onSave, onClose, saving, message, frontRef, children } = props;
  const cards = useCards();
  const known = (cards.data ?? []).flatMap((card) => card.tags);
  // Saving waits for the cards to load, because tags take the spelling of the tags on them. When
  // they can't load, only typed text still waits, because it may or may not be a tag.
  const tagsReady = cards.data !== undefined || (cards.isError && fields.typedTag.trim() === "");
  const canSave =
    !saving && tagsReady && fields.front.trim() !== "" && fields.back.trim() !== "";

  const change = (changes: Partial<CardFields>) => {
    if (!saving) onChange({ ...fields, ...changes });
  };

  const finish = (): CardFields => ({
    ...fields,
    tags: finishTags(fields.tags, fields.typedTag, known),
    typedTag: "",
  });

  const save = () => {
    if (canSave) onSave(finish());
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    save();
  };

  const saveOnShortcut = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    save();
  };

  return (
    <Column>
      {/* The shortcut works from every field in the form. */}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit} onKeyDown={saveOnShortcut}>
        <h1 className="sr-only">{title}</h1>
        <div className="flex h-16 flex-none items-center gap-3 px-6">
          <button
            type="button"
            aria-label="Close"
            className="-ml-2.5 grid size-11 flex-none cursor-pointer place-items-center"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
          <output className="min-w-0 flex-1 text-center text-sm text-muted">
            {message}
          </output>
          <button
            type="submit"
            // Not `disabled`, which would drop the focus while saving.
            aria-disabled={!canSave}
            className="min-h-[42px] cursor-pointer rounded-field bg-accent px-[22px] text-sm font-semibold text-on-accent aria-disabled:cursor-default aria-disabled:opacity-60"
            // Leaves the cursor in its field, so the phone's keyboard stays open.
            onMouseDown={(event) => event.preventDefault()}
          >
            Save
          </button>
        </div>
        {/* The extra space lets the tag list scroll up, clear of the phone's keyboard. */}
        <main className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 pt-2 pb-6 pointer-coarse:has-data-tag-list:pb-[50dvh]">
          <textarea
            ref={frontRef}
            aria-label="Front"
            placeholder="Front"
            value={fields.front}
            onChange={(event) => change({ front: event.target.value })}
            className="field h-[150px] flex-none resize-none text-lg"
          />
          <textarea
            aria-label="Back"
            placeholder="Back"
            value={fields.back}
            onChange={(event) => change({ back: event.target.value })}
            className="field h-[150px] flex-none resize-none text-lg"
          />
          <TagField
            tags={fields.tags}
            typed={fields.typedTag}
            known={known}
            loaded={cards.data !== undefined}
            failed={cards.data === undefined && cards.isError}
            saving={saving}
            onChange={change}
          />
          <fieldset className="flex flex-none rounded-field bg-chip p-1">
            <legend className="sr-only">Priority</legend>
            {priorities.map(({ value, name }) => (
              <label
                key={value}
                className="relative flex-1 cursor-pointer rounded-[16px] p-3 text-center outline-offset-2 outline-accent has-checked:bg-segment has-checked:font-semibold has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="priority"
                  value={value}
                  checked={fields.priority === value}
                  onChange={() => change({ priority: value })}
                  className="sr-only"
                />
                {name}
              </label>
            ))}
          </fieldset>
          {children?.({ canSave, finish })}
        </main>
      </form>
    </Column>
  );
}
