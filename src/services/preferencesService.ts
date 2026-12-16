const key = sessionStorage.getItem("rw.school")
  ? "rw.school.preferences"
  : "reworker.preferences";
const storage = sessionStorage.getItem("rw.school")
  ? sessionStorage
  : localStorage;
import type { UserPreferences } from "../types";
const defaults: UserPreferences = {
  theme: "dark",
  notifications: [true, true, true, true, true],
};
export const preferencesService = {
  read: () => {
    try {
      const v = JSON.parse(storage.getItem(key) || "null");
      return v &&
        ["dark", "light", "system"].includes(v.theme) &&
        Array.isArray(v.notifications)
        ? (v as UserPreferences)
        : defaults;
    } catch {
      return defaults;
    }
  },
  save: (v: UserPreferences) => {
    try {
      storage.setItem(key, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  },
};
