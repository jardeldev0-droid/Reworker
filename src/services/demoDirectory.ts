import type { Place, Person } from "../components/useNearby";

const groups = [
  [
    "Pintura",
    "Pintor",
    "Pintura de sala",
    "Textura decorativa",
    "Renovação de fachada",
    "Cor uniforme, sem respingos nas esquadrias.",
  ],
  [
    "Elétrica",
    "Eletricista",
    "Instalação de tomadas",
    "Instalação de ventilador",
    "Iluminação de cozinha",
    "Organizou os pontos e identificou os circuitos.",
  ],
  [
    "Hidráulica",
    "Encanador",
    "Reparo de torneira",
    "Troca de sifão",
    "Instalação de ducha",
    "Encontrou a origem do vazamento na primeira visita.",
  ],
  [
    "Limpeza",
    "Diarista",
    "Limpeza residencial",
    "Limpeza pós-obra",
    "Organização de armários",
    "Capricho especial nos cantos e janelas.",
  ],
  [
    "Alvenaria",
    "Pedreiro",
    "Reparo de parede",
    "Assentamento de piso",
    "Rejunte de banheiro",
    "O acabamento ficou alinhado com o piso antigo.",
  ],
  [
    "Marcenaria",
    "Marceneiro",
    "Ajuste de portas",
    "Nichos sob medida",
    "Restauração de mesa",
    "A madeira combinou muito bem com os armários.",
  ],
  [
    "Informática",
    "Técnico de informática",
    "Manutenção de computador",
    "Configuração de rede",
    "Instalação de SSD",
    "O computador voltou a iniciar rapidamente.",
  ],
  [
    "Jardinagem",
    "Jardineiro",
    "Manutenção de jardim",
    "Poda de arbustos",
    "Horta em varanda",
    "Recebi orientações para cuidar das mudas.",
  ],
  [
    "Montagem",
    "Montador de móveis",
    "Montagem de guarda-roupa",
    "Montagem de estante",
    "Montagem de escrivaninha",
    "As portas ficaram niveladas e sem ruídos.",
  ],
  [
    "Climatização",
    "Técnico de ar-condicionado",
    "Manutenção de ar-condicionado",
    "Higienização de filtros",
    "Revisão de split",
    "Deixou o ambiente limpo e o aparelho silencioso.",
  ],
  [
    "Chaves",
    "Chaveiro",
    "Troca de fechadura",
    "Cópia de chave",
    "Ajuste de trinco",
    "A porta voltou a fechar sem esforço.",
  ],
  [
    "Serviços gerais",
    "Manutenção residencial",
    "Fixação de prateleiras",
    "Instalação de cortina",
    "Ajustes domésticos",
    "Mediu tudo com cuidado e limpou a área.",
  ],
];
export const regions: Place[] = [
  ["Maurício de Nassau", -8.27, -35.969],
  ["Universitário", -8.258, -35.977],
  ["Indianópolis", -8.286, -35.951],
  ["Boa Vista", -8.272, -35.992],
  ["Salgado", -8.279, -35.946],
  ["São Francisco", -8.292, -35.983],
  ["Centro", -8.284, -35.971],
  ["Nova Caruaru", -8.251, -35.967],
  ["Petrópolis", -8.291, -35.973],
  ["Rendeiras", -8.295, -35.938],
  ["Nossa Senhora das Dores", -8.281, -35.975],
  ["Cidade Jardim", -8.262, -35.948],
].map(([label, latitude, longitude]) => ({
  label: String(label),
  latitude: Number(latitude),
  longitude: Number(longitude),
}));
export const categories = groups.map(([name, job, ...details], i) => ({
  name,
  job,
  id: "cat-" + i,
  services: details.slice(0, 3),
  description: details.slice(0, 3).join(" · "),
  comment: details[3],
}));
const names =
  "Rafael Lima|Carlos Mendes|André Ferreira|Juliana Costa|Marcos Oliveira|Pedro Almeida|Lucas Ribeiro|Bruno Santos|Felipe Rocha|Eduardo Martins|Roberto Gomes|Camila Barbosa|Lívia Cunha|Daniel Melo|Otávio Brito|Rosa Moreira|João Batista|Sandra Lopes|Nina Freitas|Manoel Rosa|Aline Barros|Hugo Matos|Ícaro Soares|Renata Moura|Diego Neves|Tânia Paiva|Paulo Castro|Clara Silva|Breno Duarte|Augusto Vieira|Marta Reis|Rita Nunes|Luiz Alves|Igor Rocha|Caio Brito|Amanda Pires".split(
    "|",
  );
export const profiles = names.map((name, i) => {
  const k = i % 12,
    t = Math.floor(i / 12),
    cat = categories[k],
    region = regions[(i + t * 5) % 12];
  const price =
    [150, 90, 120, 130, 180, 160, 80, 100, 110, 150, 70, 100][k] +
    [0, 25, -10][t];
  const availability: Person["availability"] = [4, 12, 19, 24, 32].includes(i)
    ? "BUSY"
    : [13, 21, 26, 35].includes(i)
      ? "OFFLINE"
      : "AVAILABLE";
  const experience = 2 + ((i * 7 + 4) % 19);
  const rating = t
    ? 4.5 + ((i * 3) % 6) / 10
    : [4.9, 4.8, 4.9, 4.8, 4.7, 4.9, 4.8, 4.7, 4.9, 4.8, 4.7, 4.9][k];
  const services = cat.services.map((_, j) => ({
    name: cat.services[(t + j) % 3],
    price: price + j * 35,
  }));
  const reviews = 18 + ((i * 13) % 147);
  return {
    id: "demo-" + i,
    i,
    name,
    cat,
    region: region.label,
    price,
    startingPrice: price,
    services,
    availability,
    status: {
      AVAILABLE: "Disponível",
      BUSY: "Ocupado",
      OFFLINE: "Indisponível",
    }[availability],
    latitude: region.latitude + [0.001, -0.003, 0.004][t],
    longitude: region.longitude + [0.001, 0.004, -0.003][t],
    categories: [cat.name],
    city: "Caruaru",
    state: "PE",
    rating,
    reviews,
    completed: reviews + 42 + i * 6,
    experience,
    bio: [
      "Trabalho com " +
        services[0].name.toLowerCase() +
        " e pequenos projetos em " +
        region.label +
        ". Antes da visita, combino os materiais e o prazo.",
      "Há " +
        experience +
        " anos atendo famílias de Caruaru. Minha especialidade é " +
        services[0].name.toLowerCase() +
        ". Reservo um retorno para conferir o acabamento.",
      "Atendo por horário marcado em " +
        region.label +
        " e arredores. Para " +
        services[0].name.toLowerCase() +
        ", preparo um plano por etapas para interferir pouco na rotina da casa.",
    ][t],
    start: 8 + (i % 3),
    days: i % 3 === 0 ? 6 : 5,
  };
});
export type Pro = (typeof profiles)[number];
export const person = (id: string) => profiles.find((p) => p.id === id)!;
export const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function meters(a: Place, b: Pro) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((a.latitude - b.latitude) * r) / 2) ** 2 +
    Math.cos(a.latitude * r) *
      Math.cos(b.latitude * r) *
      Math.sin(((a.longitude - b.longitude) * r) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.sqrt(Math.min(1, h))));
}
export const clean = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
