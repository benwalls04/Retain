import { useLocation, useNavigate } from "react-router";

/** Goes back to the screen before this one, or to `fallback` when this one was opened directly. */
export function useClose(fallback: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  // The first page of a visit has the key "default", and nothing of the app to go back to.
  return () =>
    void (location.key === "default" ? navigate(fallback, { replace: true }) : navigate(-1));
}
