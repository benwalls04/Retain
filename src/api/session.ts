import { api, isSignedOut } from "./client.ts";

/** Whether this device is signed in. Also renews the cookie. */
export async function checkSession(): Promise<boolean> {
  try {
    await api("GET", "/session");
    return true;
  } catch (error) {
    if (isSignedOut(error)) return false;
    throw error;
  }
}

/** Returns false when the password is wrong. */
export async function signIn(password: string): Promise<boolean> {
  try {
    await api("POST", "/session", { password });
    return true;
  } catch (error) {
    if (isSignedOut(error)) return false;
    throw error;
  }
}
