import type { Service, Work, Slot } from "../pages/professional/model";
import { api } from "./api";
export type ProfessionalProfile = {
  id: string;
  bio: string | null;
  availability_status: "AVAILABLE" | "BUSY" | "OFFLINE";
  verification_status: "VERIFIED" | "PENDING" | "REJECTED";
  professional_services: { category_id: string }[];
};
export type PublicProfile = Omit<
  ProfessionalProfile,
  "professional_services"
> & {
  users: { name: string };
  professional_services: Service[];
  photo: string | null;
  regions: { city: string; state: string }[];
  experience_years: number;
  portfolio?: Work[];
  week?: Slot[];
};
export const professionalService = {
  list: (params: URLSearchParams, signal: AbortSignal) =>
    api<PublicProfile[]>(
      "/professionals?" + params,
      "GET",
      undefined,
      true,
      signal,
    ),
  detail: (id: string, signal: AbortSignal) =>
    api<PublicProfile>(
      "/professionals/" + encodeURIComponent(id),
      "GET",
      undefined,
      true,
      signal,
    ),
};
