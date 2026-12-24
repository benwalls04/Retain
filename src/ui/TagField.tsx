import { useState } from "react";
import { showPath } from "../../shared/tags.ts";
import { ChooseTag } from "./ChooseTag.tsx";
import { Icon } from "./Icon.tsx";

interface TagFieldProps {
  /** The card's tag, or an empty list. An older card can have several. */
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Whether the card is being saved, so that it can't change. */
  saving: boolean;
}

/** The card's tag, which opens the page for choosing another. */
export function TagField({ tags, onChange, saving }: TagFieldProps) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="flex min-h-[62px] flex-none items-center gap-2 rounded-field bg-card pr-2 pl-5 outline-offset-2 outline-accent has-[>button:first-child:focus-visible]:outline-2">
      <button
        type="button"
        aria-label={tags.length === 0 ? "Choose tag" : `Tag: ${tags.map(showPath).join(", ")}`}
        aria-disabled={saving}
        className="flex min-h-[62px] min-w-0 flex-1 cursor-pointer items-center justify-between py-2.5 text-left outline-none wrap-anywhere"
        onClick={() => !saving && setChoosing(true)}
      >
        {tags.length === 0 ? (
          <>
            <span className="text-muted">Choose tag</span>
            <span className="grid size-11 place-items-center text-muted">
              <Icon name="go" />
            </span>
          </>
        ) : (
          <span>
            {tags.map((tag) => (
              <span key={tag} className="block">
                {showPath(tag)}
              </span>
            ))}
            {tags.length > 1 && (
              <span className="block text-xs text-muted">Choosing a tag replaces these</span>
            )}
          </span>
        )}
      </button>
      {tags.length > 0 && (
        <button
          type="button"
          aria-label="Remove tag"
          aria-disabled={saving}
          className="grid size-11 flex-none cursor-pointer place-items-center text-muted"
          onClick={() => !saving && onChange([])}
        >
          <Icon name="close" />
        </button>
      )}
      {choosing && (
        <ChooseTag tags={tags} onChoose={onChange} onClose={() => setChoosing(false)} />
      )}
    </div>
  );
}
