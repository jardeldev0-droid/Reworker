import { Terms } from "./Privacy";
import { demo, enterDemo, exitDemo } from "../services/demo";
import { Recovery } from "./Recovery";
import { useState } from "react";
import { authService } from "../services/authService";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Facebook, Linkedin } from "lucide-react";
import { Input, Button, Toast } from "../components/ui";

export function Auth({ mode }: { mode: "login" | "register" | "recover" }) {
  const [show, setShow] = useState(false);
  const result = new URLSearchParams(location.search).get("linkedin");
  const messages = new Map([
    ["register", "Crie uma conta profissional com o LinkedIn primeiro."],
    [
      "duplicate",
      "E-mail ou telefone já cadastrado. Entre com sua conta original.",
    ],
    [
      "email",
      "O LinkedIn não forneceu um e-mail verificado. Use o cadastro por e-mail.",
    ],
    ["error", "Não foi possível continuar com o LinkedIn. Tente novamente."],
  ]);
  const [notice, setNotice] = useState(
    messages.get(result ?? "") ??
      (location.search.includes("session=expired")
        ? "Sua sessão expirou. Entre novamente."
        : ""),
  );
  const [professional, setProfessional] = useState(Boolean(result));
  const [linkedin, setLinkedin] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const register = mode === "register";
  const feedback = notice && <Toast>{notice}</Toast>;

  if (demo)
    return (
      <>
        <Link to="/dashboard">Continuar demonstração</Link>
        <Button onClick={exitDemo}>Sair da demonstração</Button>
      </>
    );
  if (mode !== "recover") {
    return (
      <div className="login-content">
        <h2>{register ? "Crie sua conta" : "Bem-vindo de volta!"}</h2>
        <p>
          {register
            ? professional
              ? "Cadastre-se para oferecer seus serviços."
              : "Cadastre-se para solicitar e acompanhar serviços."
            : "Entre na sua conta para acompanhar seus serviços."}
        </p>
        {register && (
          <fieldset className="account-type" disabled={busy}>
            <legend>Tipo de conta</legend>
            <div>
              {(["CLIENT", "PROFESSIONAL"] as const).map((role) => (
                <label key={role}>
                  <input
                    type="radio"
                    name="role"
                    form="auth-form"
                    value={role}
                    checked={professional === (role === "PROFESSIONAL")}
                    onChange={() => {
                      setProfessional(role === "PROFESSIONAL");
                      setLinkedin(false);
                      setNotice("");
                    }}
                  />
                  <span>{role === "CLIENT" ? "Cliente" : "Profissional"}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {register && <Terms />}
        {feedback}
        {linkedin ? (
          <p>
            Usaremos o nome e o e-mail verificado do LinkedIn. Informe seu
            telefone e aceite os termos para continuar.
          </p>
        ) : (
          <>
            <Button
              className="social-login"
              type="button"
              onClick={() => setNotice("Esta opção ainda não está disponível.")}
            >
              <strong aria-hidden="true">G</strong> Continuar com Google
            </Button>
            <Button
              className="social-login"
              type="button"
              onClick={() => setNotice("Esta opção ainda não está disponível.")}
            >
              <Facebook
                aria-hidden="true"
                size={20}
                fill="currentColor"
                strokeWidth={0}
              />
              Continuar com Facebook
            </Button>
            {(!register || professional) && (
              <Button
                type="button"
                className="social-login"
                disabled={busy}
                onClick={async () => {
                  setNotice("");
                  if (register) return setLinkedin(true);
                  setBusy(true);
                  try {
                    await authService.linkedin();
                  } catch (error) {
                    setNotice((error as Error).message);
                    setBusy(false);
                  }
                }}
              >
                <Linkedin aria-hidden size={20} /> Continuar com LinkedIn
              </Button>
            )}
            <div className="login-divider">
              {register
                ? "ou cadastre-se com e-mail"
                : "ou entre com e-mail/CPF"}
            </div>
          </>
        )}
        <form
          id="auth-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setNotice("");
            setBusy(true);
            try {
              const data = new FormData(event.currentTarget);
              if (linkedin) {
                await authService.linkedin(
                  data.get("phone"),
                  data.has("terms"),
                );
                return;
              }
              if (
                !register &&
                String(data.get("identifier")).trim().toLowerCase() ===
                  "professor@reworker.demo"
              ) {
                if (data.get("password") !== "ReworkerDemo2026")
                  throw Error("Senha demonstrativa incorreta.");
                return enterDemo();
              }
              await authService.submit(register, data);
              navigate(
                data.get("role") === "PROFESSIONAL"
                  ? "/professional/onboarding"
                  : "/dashboard",
                { replace: true },
              );
            } catch (error) {
              setNotice(
                error instanceof Error
                  ? error.message
                  : "Não foi possível continuar.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {register ? (
            <>
              {!linkedin && (
                <>
                  <Input
                    name="name"
                    label="Nome"
                    placeholder="Digite seu nome"
                    required
                  />
                  <Input
                    name="email"
                    label="E-mail"
                    type="email"
                    placeholder="Digite seu e-mail"
                    required
                  />
                </>
              )}
              <Input
                name="phone"
                type="tel"
                label="Telefone com DDD"
                placeholder="(81) 90000-0000"
                required
              />
              {!linkedin && (
                <Input
                  name="cpf"
                  required={professional}
                  label={professional ? "CPF" : "CPF (opcional)"}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                />
              )}
            </>
          ) : (
            <Input
              name="identifier"
              required
              label="E-mail/CPF"
              placeholder="Digite seu e-mail ou CPF"
            />
          )}
          {!linkedin && (
            <div className="login-password">
              <Input
                name="password"
                label="Senha"
                type={show ? "text" : "password"}
                placeholder={
                  register ? "Mínimo de 8 caracteres" : "Digite sua senha"
                }
                required
                minLength={register ? 8 : 1}
                autoComplete={register ? "new-password" : "current-password"}
              />
              <button
                type="button"
                aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          )}
          {register && professional && !linkedin && (
            <Input
              required
              name="confirmPassword"
              type="password"
              label="Confirmar senha"
              autoComplete="new-password"
              minLength={8}
            />
          )}
          {!register && <Link to="/recuperar-senha">Esqueceu sua senha?</Link>}
          {register && (
            <label className="terms-check">
              <input type="checkbox" name="terms" required />
              Aceito os termos escolares (school-v2). Os dados ficam salvos no
              ambiente de testes. A publicação do perfil profissional depende de
              revisão.
            </label>
          )}
          <Button disabled={busy} type="submit">
            {linkedin
              ? "Continuar com LinkedIn"
              : register
                ? "Criar conta"
                : "Entrar na conta"}
          </Button>
          {linkedin && (
            <Button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setLinkedin(false);
                setNotice("");
              }}
            >
              Usar e-mail
            </Button>
          )}
        </form>
        {register ? (
          <p>
            Já tem uma conta? <Link to="/login">Entrar</Link>
          </p>
        ) : (
          <p>
            Ainda não tem uma conta? <Link to="/cadastro">Cadastre-se</Link>
          </p>
        )}
        <small>Ambiente de testes. Use apenas dados fictícios.</small>
      </div>
    );
  }

  return <Recovery />;
}
