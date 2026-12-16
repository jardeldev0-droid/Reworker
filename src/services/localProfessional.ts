import type { Category } from "../types";
import type { Person, Place } from "../components/useNearby";
import type { PublicProfile } from "./professionalService";

export const localId = "rafael-lima-local";
const point = { latitude: -8.28, longitude: -35.96 };
const region = { city: "Caruaru", state: "PE" };
export const localPreview =
  !sessionStorage.getItem("rw.school") && import.meta.env.DEV &&
  ["localhost", "127.0.0.1"].includes(location.hostname) &&
  import.meta.env.VITE_DEMO_CARUARU !== "true";

export function localProfessional(
  categories: Category[],
): PublicProfile | undefined {
  if (!localPreview) return;
  const category = categories.find((c) => /pintura|pintor/i.test(c.name));
  return {
    id: localId,
    users: { name: "Rafael Lima" },
    photo: null,
    regions: [region],
    experience_years: 6,
    availability_status: "AVAILABLE",
    verification_status: "PENDING",
    bio: "Pintura de interiores e acabamento em Caruaru. Perfil de teste sem atendimento real.",
    professional_services: [
      {
        id: "pintura-local",
        category_id: category?.id ?? "pintura-local",
        name: category?.name ?? "Pintura",
        description: "Pintura de paredes internas e acabamento",
        base_price: "150.00",
        pricing: "STARTING",
        is_active: true,
      },
    ],
    week: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      start: "08:00",
      end: "18:00",
    })),
  };
}
export function matchesLocal(p: PublicProfile, f: Record<string, string>) {
  const s = p.professional_services[0];
  const price = Number(s.base_price);
  return (
    (!f.category || f.category === s.category_id) &&
    (!f.city || f.city.trim().toLowerCase() === "caruaru") &&
    (!f.state || f.state.toUpperCase() === "PE") &&
    (!f.availability || f.availability === p.availability_status) &&
    (!f.minPrice || price >= Number(f.minPrice)) &&
    (!f.maxPrice || price <= Number(f.maxPrice)) &&
    (!f.experience || p.experience_years >= Number(f.experience)) &&
    (!f.q ||
      [p.users.name, s.name, s.description]
        .join(" ")
        .toLowerCase()
        .includes(f.q.trim().toLowerCase()))
  );
}
export function nearbyLocal(
  categories: Category[],
  place: Place,
  filters: Record<string, string>,
): Person | undefined {
  const p = localProfessional(categories);
  if (!p || !matchesLocal(p, filters)) return;
  const rad = Math.PI / 180;
  const a =
    Math.sin(((place.latitude - point.latitude) * rad) / 2) ** 2 +
    Math.cos(point.latitude * rad) *
      Math.cos(place.latitude * rad) *
      Math.sin(((place.longitude - point.longitude) * rad) / 2) ** 2;
  const meters = 12742000 * Math.asin(Math.sqrt(a));
  if (meters > Math.min(20, Number(filters.radiusKm)) * 1000) return;
  return {
    ...point,
    ...region,
    id: p.id,
    name: p.users.name,
    categories: [p.professional_services[0].name],
    availability: p.availability_status,
    startingPrice: Number(p.professional_services[0].base_price),
    distanceMeters: Math.round(meters / 100) * 100,
  };
}
