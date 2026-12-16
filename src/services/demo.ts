import { matchesLocal } from "./localProfessional";
import type { PublicProfile } from "./professionalService";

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
export const categories = [
  "Pintura",
  "Elétrica",
  "Jardinagem",
  "Hidráulica",
].map((name, i) => ({
  id: "demo-cat-" + i,
  name,
  description: "Serviços de " + name.toLowerCase(),
}));
export const profiles: PublicProfile[] = [
  "Rafael Lima",
  "Ana Luz",
  "Bia Flores",
  "André Silva",
].map((name, i) => ({
  id: "demo-" + i,
  users: { name },
  photo: null,
  regions: [{ city: "Caruaru", state: "PE" }],
  experience_years: 4 + i,
  availability_status: "AVAILABLE",
  verification_status: "PENDING",
  bio:
    [
      "Pintura de interiores",
      "Instalação de luminárias",
      "Manutenção de jardins",
      "Reparo de torneiras",
    ][i] + " em Caruaru. Atendimento fictício.",
  professional_services: [
    {
      id: "demo-service-" + i,
      category_id: categories[i].id,
      name: categories[i].name,
      description: categories[i].description,
      base_price: String(150 + i * 20),
      pricing: "STARTING",
      is_active: true,
    },
  ],
  week: Array.from({ length: 5 }, (_, j) => ({
    weekday: j + 1,
    start: "08:00",
    end: "17:00",
  })),
}));
export function demoRequest(path: string, method: string): unknown {
  if (method !== "GET") throw Error("Ação indisponível na demonstração.");
  const [route, query] = path.split("?");
  const f = Object.fromEntries(new URLSearchParams(query));
  const list = profiles.filter((p) => matchesLocal(p, f));
  switch (route) {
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
    case "/professionals":
      return list;
    case "/location/search":
      return [{ latitude: -8.285, longitude: -35.96, label: "Caruaru, PE" }];
    case "/location/reverse":
      return { label: "Caruaru, PE" };
    case "/professionals/nearby":
      return {
        hasNext: false,
        items: list
          .map((p) => {
            const i = profiles.indexOf(p),
              latitude = -8.28 - i * 0.004,
              longitude = -35.96 + (i % 2) * 0.006;
            return {
              latitude,
              longitude,
              id: p.id,
              name: p.users.name,
              categories: [categories[i].name],
              availability: "AVAILABLE",
              startingPrice: 150 + i * 20,
              city: "Caruaru",
              state: "PE",
              distanceMeters: Math.round(
                Math.hypot(
                  (latitude - Number(f.latitude)) * 111000,
                  (longitude - Number(f.longitude)) * 110000,
                ),
              ),
            };
          })
          .filter((p) => p.distanceMeters <= Number(f.radiusKm) * 1000)
          .sort((a, b) => a.distanceMeters - b.distanceMeters),
      };
    default: {
      const profile = profiles.find((p) => route === "/professionals/" + p.id);
      if (profile) return profile;
      throw Error("Recurso indisponível na demonstração.");
    }
  }
}
