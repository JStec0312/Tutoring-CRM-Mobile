const storageKey = "pending-student-invitation";
let pendingToken: string | null = null;

// Keep native navigation in memory and survive browser reloads in this tab.
// Storage can be unavailable in private browsing; navigation still works in memory.
export function getPendingInvitation(): string | null {
  try {
    if (typeof sessionStorage !== "undefined") {
      return sessionStorage.getItem(storageKey) ?? pendingToken;
    }
  } catch {
    return pendingToken;
  }
  return pendingToken;
}

export function setPendingInvitation(token: string | null) {
  pendingToken = token;
  try {
    if (typeof sessionStorage !== "undefined") {
      if (token) {
        sessionStorage.setItem(storageKey, token);
      } else {
        sessionStorage.removeItem(storageKey);
      }
    }
  } catch {
    // The in-memory value remains available when storage is blocked.
  }
}
