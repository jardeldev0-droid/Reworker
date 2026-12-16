import { Link } from "react-router-dom";
import { useState } from "react";
import { api } from "../services/api";
import { Button, Card } from "../components/ui";
export function Terms() {
  return (
    <details>
      <summary>Termos de uso e privacidade · school-v2</summary>
      <p>
        Ambiente escolar para avaliação. Use apenas dados fictícios. Não
        compartilhe documentos, endereços pessoais ou dados de terceiros. Este
        ambiente não permite combinar atendimentos reais.
      </p>
      <p>
        O botão de demonstração mantém a simulação na aba até a saída. O mapa
        pode carregar imagens de um provedor externo. A pesquisa manual é
        opcional.
      </p>
      <p>
        Fora da demonstração, o cadastro envia nome, e-mail, telefone, senha e,
        quando informado, CPF para a API. O servidor guarda o hash da senha e o
        aceite. Cookies mantêm a sessão. Perfis aprovados podem exibir nome,
        foto, serviços e regiões no catálogo. O LinkedIn é opcional e não
        comprova qualificação.
      </p>
      <p>
        Solicitações de correção e exclusão ficam em Configurações quando o
        canal estiver habilitado. O prazo de retenção e o responsável pelo
        atendimento precisam ser definidos antes do uso com dados reais.
      </p>
    </details>
  );
}
export function Privacy() {
  const [notice, set] = useState("");
  async function request(kind: string) {
    try {
      set(
        (await api<{ message: string }>("/me/privacy", "POST", { kind }))
          .message,
      );
    } catch (error) {
      set((error as Error).message);
    }
  }
  return (
    <Card>
      <Link to="/recuperar-senha">Redefinir senha por e-mail</Link>
      <Terms />
      {import.meta.env.VITE_PRIVACY_REQUESTS === "enabled" && (
        <>
          <Button onClick={() => request("correction")}>
            Solicitar correção
          </Button>
          <Button onClick={() => request("deletion")}>
            Solicitar análise de exclusão
          </Button>
          <p role="status">{notice}</p>
        </>
      )}
    </Card>
  );
}
