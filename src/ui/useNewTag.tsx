import { useRef, useState } from "react";
import { cleanName, depthOf, lastLevel } from "../../shared/tags.ts";
import { useAddTag } from "../api/queries.ts";
import { NameRow } from "./TagTree.tsx";

/** The tag that was added, or null when there was nothing to add. */
type Added = { tag: string } | null | "failed";

/** The box for adding a tag, which opens under the tag it goes into. */
export function useNewTag(onAdded: (tag: string) => void) {
  const addTag = useAddTag();
  const [box, setBox] = useState<{ parent: string; name: string } | null>(null);
  /** The add that is running. Set at once, so a second tap joins it instead of adding again. */
  const adding = useRef<Promise<Added> | null>(null);
  /** Whether the user moved on while the tag was being added, so it is kept but not used. */
  const dismissed = useRef(false);

  /** Opens the box under a tag, or closes it when it is there already. */
  const toggle = (parent: string) => {
    if (adding.current) return;
    addTag.reset();
    setBox(box?.parent === parent ? null : { parent, name: "" });
  };

  const close = () => {
    dismissed.current = true;
    setBox(null);
  };

  const add = async (tag: { parent: string; name: string }): Promise<Added> => {
    dismissed.current = false;
    try {
      const added = await addTag.mutateAsync(tag);
      if (dismissed.current) return null;
      setBox(null);
      onAdded(added);
      return { tag: added };
    } catch {
      return dismissed.current ? null : "failed";
    } finally {
      adding.current = null;
    }
  };

  /** Adds the tag and closes the box. */
  const submit = async (): Promise<Added> => {
    if (adding.current) return adding.current;
    if (!box || cleanName(box.name) === "") return null;
    adding.current = add(box);
    return adding.current;
  };

  /** The box, when it is open under this tag. */
  const rowUnder = (parent: string) =>
    box?.parent === parent && (
      <NameRow
        depth={depthOf(parent) + 1}
        label="New tag name"
        placeholder={parent === "" ? "New tag" : `Inside ${lastLevel(parent)}`}
        name={box.name}
        onChange={(name) => {
          if (!adding.current) setBox({ parent, name });
        }}
        onSubmit={() => void submit()}
        onCancel={close}
        action="Add"
        problem={addTag.isError ? "Can’t add this tag. Try again." : null}
      />
    );

  return { parent: box?.parent ?? null, isAdding: addTag.isPending, toggle, close, submit, rowUnder };
}
