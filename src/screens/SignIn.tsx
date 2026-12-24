import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type SubmitEvent } from "react";
import { sessionKey } from "../api/queries.ts";
import { signIn } from "../api/session.ts";
import { Column } from "../ui/Column.tsx";

export function SignIn() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const attempt = useMutation({
    mutationFn: signIn,
    onSuccess: async (signedIn) => {
      if (!signedIn) return;
      // A check sent before signing in would otherwise answer late and undo it.
      await queryClient.cancelQueries({ queryKey: sessionKey });
      queryClient.setQueryData(sessionKey, true);
    },
  });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!attempt.isPending) attempt.mutate(password);
  };

  const problem = attempt.isError
    ? "Can’t sign in right now. Try again."
    : attempt.data === false && "Wrong password";

  return (
    <Column>
      <main className="flex flex-1 flex-col justify-center px-6 pb-[70px]">
        <h1 className="mb-[22px] text-center text-4xl font-semibold">Retain</h1>
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          {/* Password managers save a password under a username. */}
          <input type="text" autoComplete="username" value="retain" readOnly hidden />
          <input
            type="password"
            autoComplete="current-password"
            aria-label="Password"
            aria-invalid={attempt.data === false}
            placeholder="Password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="field"
          />
          <button type="submit" className="btn">
            Sign in
          </button>
          <p role="alert" className="min-h-[1.4em] text-center text-danger">
            {problem}
          </p>
        </form>
      </main>
    </Column>
  );
}
