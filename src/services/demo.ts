import { categories } from "./demoDirectory";
const key = "rw.school";
export const demo = sessionStorage.getItem(key) === "on";
export function enterDemo() {
  sessionStorage.setItem(key, "on");
  location.replace("/dashboard");
}
export function exitDemo() {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith(key)) sessionStorage.removeItem(k);
  location.replace("/login");
}
export function demoRequest(path: string, method: string): unknown {
  if (method !== "GET") throw Error("Ação indisponível na demonstração.");
  switch (path) {
    case "/me":
      return {
        id: "demo-client",
        name: "Professor — Demonstração",
        role: "CLIENT",
        email: "professor@reworker.demo",
        phone: "",
        avatar_url: null,
        professional_profiles: null,
      };
    case "/categories":
      return categories;
    case "/communication":
      return { enabled: false, bookingsEnabled: false };
    default:
      throw Error("Recurso indisponível.");
  }
}
