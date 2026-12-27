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
  /** A plainer look, for use inside a draft. */
  compact?: boolean;
}

/** The card's tag, which opens the page for choosing another. */
export function TagField({ tags, onChange, saving, compact = false }: TagFieldProps) {
  const [choosing, setChoosing] = useState(false);
  return (
    <div
      className={`flex flex-none items-center gap-2 outline-accent has-[>button:first-child:focus-visible]:outline-2 ${compact ? "border-t border-line py-2 pl-1.5 -outline-offset-2" : "min-h-[62px] rounded-field bg-card pr-2 pl-5 outline-offset-2"}`}
    >
      <button
        type="button"
        aria-label={tags.length === 0 ? "Choose tag" : `Tag: ${tags.map(showPath).join(", ")}`}
        aria-disabled={saving}
        className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between text-left outline-none wrap-anywhere ${compact ? "min-h-11" : "min-h-[62px] py-2.5"}`}
        onClick={() => !saving && setChoosing(true)}
      >
        {tags.length === 0 ? (
          <>
            <span className="text-muted">Choose tag</span>
            <span className={`grid size-11 place-items-center text-muted ${compact ? "-mr-2" : ""}`}>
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
          className={`grid size-11 flex-none cursor-pointer place-items-center text-muted ${compact ? "-mr-2" : ""}`}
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
