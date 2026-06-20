import type { Credentials } from "../types";

const KEY = "televault.phone";

export function loadCredentials(): Credentials {
  return { apiId: "", apiHash: "", phone: localStorage.getItem(KEY) ?? "" };
}

export function saveCredentials(credentials: Credentials) {
  localStorage.setItem(KEY, credentials.phone);
}

export function clearCredentials() {
  localStorage.removeItem(KEY);
}
