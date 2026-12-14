import type {ReactNode,ButtonHTMLAttributes,InputHTMLAttributes,SelectHTMLAttributes} from 'react';
export function Button(p:ButtonHTMLAttributes<HTMLButtonElement>){return <button {...p}/>}
export function Input({label,...p}:InputHTMLAttributes<HTMLInputElement>&{label:string}){return <label className="field">{label}<input {...p}/></label>}
export function Select(p:SelectHTMLAttributes<HTMLSelectElement>){return <select {...p}/>}
export function Card({children}:{children:ReactNode}){return <section className="card">{children}</section>}
export function Badge({children}:{children:ReactNode}){return <span className="badge">{children}</span>}
export function Avatar({name}:{name:string}){return <span className="avatar" aria-hidden="true">{name.split(' ').map(n=>n[0]).slice(0,2).join('')}</span>}
export function Rating({value}:{value:number}){return <span className="rating">★ {value.toFixed(1)}</span>}
export function EmptyState({children}:{children:ReactNode}){return <div className="empty">{children}</div>}
export function Loading(){return <p role="status">Carregando…</p>}
export function ErrorState({children}:{children:ReactNode}){return <p role="alert">{children}</p>}
export function Toast({children}:{children:ReactNode}){return <p role="status" className="badge">{children}</p>}
export function Modal({children,onClose}:{children:ReactNode;onClose:()=>void}){return <dialog open aria-label="Informação">{children}<Button onClick={onClose}>Fechar</Button></dialog>}
