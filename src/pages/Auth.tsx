import { useState } from 'react'
import { authService } from '../services/authService'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Facebook } from 'lucide-react'
import { Input, Button, Toast } from '../components/ui'

export function Auth({ mode }: { mode: 'login' | 'register' | 'recover' }) {
  const [show, setShow] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const register = mode === 'register'
  const feedback = notice && <Toast>{notice}</Toast>

  if (mode !== 'recover') {
    return (
      <div className="login-content">
        <h2>{register ? 'Crie sua conta' : 'Bem-vindo de volta!'}</h2>
        <p>{register ? 'Cadastre-se para solicitar e acompanhar serviços.' : 'Entre na sua conta para acompanhar seus serviços.'}</p>
        <Button className="social-login" type="button" onClick={() => setNotice('Esta opção ainda não está disponível.')}>
          <strong aria-hidden="true">G</strong> Continuar com Google
        </Button>
        <Button className="social-login" type="button" onClick={() => setNotice('Esta opção ainda não está disponível.')}>
          <Facebook aria-hidden="true" size={20} fill="currentColor" strokeWidth={0} />
          Continuar com Facebook
        </Button>
        <div className="login-divider">{register ? 'ou cadastre-se com e-mail' : 'ou entre com e-mail/CPF'}</div>
        <form onSubmit={async event => {
          event.preventDefault()
          setNotice('')
          setBusy(true)
          try {
            const data = new FormData(event.currentTarget)
            await authService.submit(register, data)
            navigate(data.get('role') === 'PROFESSIONAL' ? '/configuracoes' : '/dashboard', {replace:true})
          } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Não foi possível continuar.')
          } finally { setBusy(false) }
        }}>
          {register ? (
            <>
              <Input name="name" label="Nome" placeholder="Digite seu nome" required />
              <Input name="email" label="E-mail" type="email" placeholder="Digite seu e-mail" required />
              <Input name="phone" type="tel" label="Telefone com DDD" placeholder="(81) 90000-0000" required />
              <Input name="cpf" label="CPF (opcional)" inputMode="numeric" placeholder="000.000.000-00" />
              <label className="field">Tipo de conta
                <select name="role"><option value="CLIENT">Cliente</option><option value="PROFESSIONAL">Profissional</option></select>
              </label>
            </>
          ) : (
            <Input name="identifier" required label="E-mail/CPF" placeholder="Digite seu e-mail ou CPF" />
          )}
          <div className="login-password">
            <Input name="password" label="Senha" type={show ? 'text' : 'password'} placeholder={register ? 'Mínimo de 8 caracteres' : 'Digite sua senha'} required minLength={register ? 8 : 1} autoComplete={register ? "new-password" : "current-password"} />
            <button type="button" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
              onClick={() => setShow(!show)}>
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {!register && <Link to="/recuperar-senha">Esqueceu sua senha?</Link>}
          {register && <label className="terms-check">
            <input type="checkbox" name="terms" required />
            Aceito os termos de teste (v1). Os dados ficam salvos no ambiente de testes. Nome, bio e serviços dos profissionais ficam visíveis a usuários cadastrados.
          </label>}
          <Button disabled={busy} type="submit">{register ? 'Criar conta' : 'Entrar na conta'}</Button>
        </form>
        {feedback}
        {register ? (
          <p>Já tem uma conta? <Link to="/login">Entrar</Link></p>
        ) : (
          <p>Ainda não tem uma conta? <Link to="/cadastro">Cadastre-se</Link></p>
        )}
        <small>Ambiente de testes. Use apenas dados fictícios.</small>
      </div>
    )
  }

  return (
    <>
      <h2>Recuperar senha</h2>
      <p className="muted">Interface demonstrativa. Não informe dados reais.</p>
      <form onSubmit={event => {
        event.preventDefault()
        setNotice('Esta opção ainda não está disponível.')
      }}>
        <Input label="E-mail" placeholder="exemplo@teste.invalid" />
        <Button>Recuperar</Button>
      </form>
      {feedback}
      <Link to="/login">Voltar ao login</Link>

      <small>Termos de uso — em desenvolvimento</small>
    </>
  )
}
