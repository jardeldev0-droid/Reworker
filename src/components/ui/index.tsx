import type {
  ReactNode,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
} from "react";
export function Button(p: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} />;
}
export function Input({
  label,
  ...p
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      {label}
      <input {...p} />
    </label>
  );
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} />;
}
export function Card({ children }: { children: ReactNode }) {
  return <section className="card">{children}</section>;
}
export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}
export function Avatar({ name }: { name: string }) {
  return (
    <svg
      className="avatar"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.3"
      style={{ background: "transparent", color: "var(--text)" }}
      role="img"
      aria-label={`${name} sem foto de perfil`}
    >
      <circle cx="16" cy="8.5" r="4.5" />
      <path d="M6.5 28v-2.5a9.5 9.5 0 0 1 19 0V28" />
    </svg>
  );
}
export function Rating({ value }: { value: number }) {
  return <span className="rating">★ {value.toFixed(1)}</span>;
}
export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function Loading() {
  return <p role="status">Carregando…</p>;
}
export function ErrorState({ children }: { children: ReactNode }) {
  return <p role="alert">{children}</p>;
}
export function Toast({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="badge">
      {children}
    </p>
  );
}
export function Modal({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <dialog open aria-label="Informação">
      {children}
      <Button onClick={onClose}>Fechar</Button>
    </dialog>
  );
}
