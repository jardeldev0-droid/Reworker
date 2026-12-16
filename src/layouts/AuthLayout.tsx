import { Outlet, useMatch } from "react-router-dom";
import { Zap, CalendarDays, ShieldCheck } from "lucide-react";
import "./AuthLayout.css";

export function AuthLayout() {
  const isLogin = useMatch("/login");
  const showHouse = !useMatch("/recuperar-senha");
  const isRegister = useMatch("/cadastro");

  return (
    <div className={isRegister ? "auth auth-register" : isLogin ? "auth auth-login" : "auth"}>
      <section className={showHouse ? "hero login-hero" : "hero"}>
        <img src="/logos/wordmark.webp" alt="Reworker" />
        <h1>
          Serviços para{showHouse ? <br /> : " "}
          sua casa, de{showHouse ? <br /> : " "}
          forma <em>prática</em>
          {showHouse ? <br /> : " "}e <em>segura.</em>
        </h1>
        {showHouse ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 414 536"
            preserveAspectRatio="none"
          >
            <path d="M344 -8 294 94 Q276 136 320 136 H420" />
            <path d="M224 544 358 255 Q369 230 396 230 H420" />
          </svg>
        ) : (
          <>
            <p>
              <Zap /> Encontre profissionais próximos
            </p>
            <p>
              <CalendarDays /> Solicite o serviço com facilidade
            </p>
            <p>
              <ShieldCheck /> Acompanhe o atendimento de ponta a ponta
            </p>
          </>
        )}
      </section>
      <section className="authform">
        <img src="/logos/wordmark.webp" alt="Reworker" />
        <Outlet />
      </section>
    </div>
  );
}
