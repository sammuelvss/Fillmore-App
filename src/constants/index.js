import { hojeLocal } from "../utils/format";

// Constantes centralizadas de domínio (turnos escolares, sentidos de viagem, dias da semana, vínculos multi-rota e status)

export const TURNOS = {
  MANHA: {
    value: "MANHA",
    label: "Turno da Manhã",
    shortLabel: "Manhã",
    icon: "weather-sunny",
  },
  TARDE: {
    value: "TARDE",
    label: "Turno da Tarde",
    shortLabel: "Tarde",
    icon: "weather-sunset",
  },
};

export const TURNO_LABELS = {
  MANHA: "Manhã",
  TARDE: "Tarde",
  AMBOS: "Dia todo",
};

export const SENTIDOS = {
  IDA: {
    value: "IDA",
    label: "Ida (Busca → Escola)",
    shortLabel: "Ida",
    acaoCheckin: "Embarcou",
    icon: "bus-school",
  },
  VOLTA: {
    value: "VOLTA",
    label: "Volta (Escola → Entrega)",
    shortLabel: "Volta",
    acaoCheckin: "Entregue",
    icon: "home-import-outline",
  },
};

export const MODALIDADES = {
  IDA_E_VOLTA: {
    value: "IDA_E_VOLTA",
    label: "Ida e Volta",
    shortLabel: "Ida e Volta",
    icon: "swap-horizontal-bold",
    bg: "#DBEAFE",
    color: "#1E40AF",
    text: "#1E40AF",
  },
  APENAS_IDA: {
    value: "APENAS_IDA",
    label: "Só Ida",
    shortLabel: "Só Ida",
    icon: "arrow-right-bold",
    bg: "#FFEDD5",
    color: "#9A3412",
    text: "#9A3412",
  },
  APENAS_VOLTA: {
    value: "APENAS_VOLTA",
    label: "Só Volta",
    shortLabel: "Só Volta",
    icon: "arrow-left-bold",
    bg: "#EDE9FE",
    color: "#5B21B6",
    text: "#5B21B6",
  },
};

export const DIAS_PADRAO_ROTA = [1, 2, 3, 4, 5]; // Seg a Sex

export const DIAS_SEMANA = [
  { value: 1, short: "Seg", label: "Segunda-feira" },
  { value: 2, short: "Ter", label: "Terça-feira" },
  { value: 3, short: "Qua", label: "Quarta-feira" },
  { value: 4, short: "Qui", label: "Quinta-feira" },
  { value: 5, short: "Sex", label: "Sexta-feira" },
  { value: 6, short: "Sáb", label: "Sábado" },
  { value: 0, short: "Dom", label: "Domingo" },
];

export const MAPA_DIA_SEMANA = {
  0: { short: "Dom", label: "Domingo" },
  1: { short: "Seg", label: "Segunda-feira" },
  2: { short: "Ter", label: "Terça-feira" },
  3: { short: "Qua", label: "Quarta-feira" },
  4: { short: "Qui", label: "Quinta-feira" },
  5: { short: "Sex", label: "Sexta-feira" },
  6: { short: "Sáb", label: "Sábado" },
};

export const normalizarDiasRota = (dias, fallbackPadrao = true) => {
  if (!Array.isArray(dias)) {
    return fallbackPadrao ? [...DIAS_PADRAO_ROTA] : [];
  }
  const limpos = [
    ...new Set(
      dias
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    ),
  ].sort((a, b) => a - b);

  if (limpos.length === 0) {
    return fallbackPadrao ? [...DIAS_PADRAO_ROTA] : [];
  }
  return limpos;
};

export const extrairDiaSemanaISO = (dataISO) => {
  const partes = String(dataISO || "")
    .slice(0, 10)
    .split("-")
    .map(Number);
  if (partes.length !== 3 || partes.some((n) => Number.isNaN(n))) {
    return new Date().getDay();
  }
  const [ano, mes, dia] = partes;
  return new Date(ano, mes - 1, dia).getDay();
};

export const nomeDiaSemanaPorISO = (dataISO, curto = false) => {
  const d = extrairDiaSemanaISO(dataISO);
  const info = MAPA_DIA_SEMANA[d] || { short: "", label: "" };
  return curto ? info.short : info.label;
};

export const formatarDiasRegraAgenda = (diasSemana = []) => {
  const ordem = [1, 2, 3, 4, 5, 6, 0];
  const ordenados = [...new Set((diasSemana || []).map(Number))].sort(
    (a, b) => ordem.indexOf(a) - ordem.indexOf(b),
  );
  return ordenados.map((d) => MAPA_DIA_SEMANA[d]?.short || String(d)).join(", ");
};

export const formatarDiasRotaCurto = (diasSemana) => {
  const dias = normalizarDiasRota(diasSemana, true);
  if (dias.length === 5 && [1, 2, 3, 4, 5].every((d) => dias.includes(d))) {
    return "Seg a Sex";
  }
  if (dias.length === 6 && [1, 2, 3, 4, 5, 6].every((d) => dias.includes(d))) {
    return "Seg a Sáb";
  }
  return formatarDiasRegraAgenda(dias);
};

export const rotaOperaNaData = (rota, dataISO) => {
  if (!rota) return false;
  const dia = extrairDiaSemanaISO(dataISO || hojeLocal());
  return normalizarDiasRota(rota.diasSemana, true).includes(dia);
};

// Combina vinculosRotas (múltiplas rotas, sentidos livres por rota e dias específicos) + FKs legadas
export const extrairVinculosEfetivos = (aluno) => {
  if (!aluno) return [];
  const mapa = new Map();
  const lista = Array.isArray(aluno.vinculosRotas) ? aluno.vinculosRotas : [];

  for (const v of lista) {
    if (!v || !v.rotaId) continue;
    const diasCustom =
      Array.isArray(v.diasSemana) && v.diasSemana.length > 0
        ? normalizarDiasRota(v.diasSemana, false)
        : null;

    mapa.set(String(v.rotaId), {
      rotaId: String(v.rotaId),
      ida: Boolean(v.ida),
      volta: Boolean(v.volta),
      diasSemana: diasCustom && diasCustom.length > 0 ? diasCustom : null,
      ordemIda: v.ordemIda ?? null,
      ordemVolta: v.ordemVolta ?? null,
      enderecoIda: v.enderecoIda || null,
      latitudeIda: v.latitudeIda ?? null,
      longitudeIda: v.longitudeIda ?? null,
      enderecoVolta: v.enderecoVolta || null,
      latitudeVolta: v.latitudeVolta ?? null,
      longitudeVolta: v.longitudeVolta ?? null,
    });
  }

  const rIda = aluno.rotaIdaId || aluno.rotaIda?.id;
  if (rIda && !mapa.has(String(rIda))) {
    const k = String(rIda);
    const rVolta = aluno.rotaVoltaId || aluno.rotaVolta?.id;
    mapa.set(k, {
      rotaId: k,
      ida: true,
      volta: String(rVolta || "") === k,
      diasSemana: null,
      ordemIda: aluno.ordemNaRotaIda ?? null,
      ordemVolta: String(rVolta || "") === k ? (aluno.ordemNaRotaVolta ?? null) : null,
      enderecoIda: null,
      latitudeIda: null,
      longitudeIda: null,
      enderecoVolta: null,
      latitudeVolta: null,
      longitudeVolta: null,
    });
  }

  const rVolta = aluno.rotaVoltaId || aluno.rotaVolta?.id;
  if (rVolta && !mapa.has(String(rVolta))) {
    const k = String(rVolta);
    mapa.set(k, {
      rotaId: k,
      ida: false,
      volta: true,
      diasSemana: null,
      ordemIda: null,
      ordemVolta: aluno.ordemNaRotaVolta ?? null,
      enderecoIda: null,
      latitudeIda: null,
      longitudeIda: null,
      enderecoVolta: null,
      latitudeVolta: null,
      longitudeVolta: null,
    });
  }

  return Array.from(mapa.values()).filter((v) => v.ida || v.volta);
};

// Calcula a modalidade efetiva exibida no badge do aluno (derivada dos vínculos reais quando existirem)
export const modalidadeEfetivaDoAluno = (aluno) => {
  const vinculos = extrairVinculosEfetivos(aluno);
  if (vinculos.length === 0) {
    return aluno?.modalidade || "IDA_E_VOLTA";
  }
  const temIda = vinculos.some((v) => v.ida);
  const temVolta = vinculos.some((v) => v.volta);
  if (temIda && temVolta) return "IDA_E_VOLTA";
  if (temIda) return "APENAS_IDA";
  if (temVolta) return "APENAS_VOLTA";
  return aluno?.modalidade || "IDA_E_VOLTA";
};

// Verifica se o aluno está vinculado a determinada rota (e opcionalmente sentido e dataISO)
export const alunoVinculadoNaRota = (
  aluno,
  rotaId,
  sentido = null,
  dataISO = null,
) => {
  if (!aluno || !rotaId) {
    return {
      vinculado: false,
      ida: false,
      volta: false,
      diasSemana: null,
      ordemIda: null,
      ordemVolta: null,
      vinculo: null,
    };
  }
  const v = extrairVinculosEfetivos(aluno).find(
    (item) => String(item.rotaId) === String(rotaId),
  );
  if (!v) {
    return {
      vinculado: false,
      ida: false,
      volta: false,
      diasSemana: null,
      ordemIda: null,
      ordemVolta: null,
      vinculo: null,
    };
  }

  if (dataISO && Array.isArray(v.diasSemana) && v.diasSemana.length > 0) {
    const dia = extrairDiaSemanaISO(dataISO);
    if (!v.diasSemana.includes(dia)) {
      return {
        vinculado: false,
        ida: v.ida,
        volta: v.volta,
        diasSemana: v.diasSemana,
        ordemIda: v.ordemIda,
        ordemVolta: v.ordemVolta,
        vinculo: v,
      };
    }
  }

  const vinculado =
    sentido === "IDA" ? v.ida : sentido === "VOLTA" ? v.volta : v.ida || v.volta;

  return {
    vinculado,
    ida: v.ida,
    volta: v.volta,
    diasSemana: v.diasSemana,
    ordemIda: v.ordemIda,
    ordemVolta: v.ordemVolta,
    vinculo: v,
  };
};

export const formatarSentidoRegra = (sentido) => {
  const s = String(sentido || "AMBOS").toUpperCase();
  if (s === "IDA") return "Só na Ida";
  if (s === "VOLTA") return "Só na Volta";
  return "Ida e Volta";
};

export const formatarTurnoRegra = (turno) => {
  const t = String(turno || "TODOS").toUpperCase();
  if (t === "MANHA") return "Manhã";
  if (t === "TARDE") return "Tarde";
  return "Manhã e Tarde";
};

// Resolve no cliente o endereço do aluno com os 4 níveis de prioridade do back-end
export const resolverEnderecoDoDia = (
  aluno,
  dataISO,
  sentido = "IDA",
  rotaContexto = null,
) => {
  if (!aluno) {
    return {
      endereco: "",
      apelido: null,
      isEspecial: false,
      isUrgencia: false,
      isEnderecoDaRota: false,
    };
  }
  const ehVolta = String(sentido || "IDA").toUpperCase() === "VOLTA";
  const sentidoAlvo = ehVolta ? "VOLTA" : "IDA";
  const turnoAlvo = rotaContexto?.turno
    ? String(rotaContexto.turno).toUpperCase()
    : null;
  const rotaIdAlvo = rotaContexto?.id ? String(rotaContexto.id) : null;
  const dataAlvo = String(dataISO || hojeLocal()).slice(0, 10);
  const diaSemana = extrairDiaSemanaISO(dataAlvo);

  // 1ª prioridade: Urgência pontual avisada pelo responsável
  const pontuais = Array.isArray(aluno.alteracoesPontuais)
    ? aluno.alteracoesPontuais
    : [];
  if (pontuais.length > 0 && dataAlvo) {
    const doDiaExato = pontuais.filter((p) => {
      if (!p?.endereco || String(p.data || "").slice(0, 10) !== dataAlvo) {
        return false;
      }
      const pt = String(p.turno || "AMBOS").toUpperCase();
      if (turnoAlvo && pt !== "AMBOS" && pt !== "TODOS" && pt !== turnoAlvo) {
        return false;
      }
      const ps = String(p.sentido || "AMBOS").toUpperCase();
      return ps === sentidoAlvo || ps === "AMBOS";
    });

    const pontualExata =
      doDiaExato.find(
        (p) =>
          String(p.turno || "AMBOS").toUpperCase() === turnoAlvo &&
          String(p.sentido || "AMBOS").toUpperCase() === sentidoAlvo,
      ) ||
      doDiaExato.find(
        (p) => String(p.sentido || "AMBOS").toUpperCase() === sentidoAlvo,
      ) ||
      doDiaExato[0];

    if (pontualExata) {
      return {
        endereco: pontualExata.endereco,
        apelido: pontualExata.apelido || "Urgência avisada pelo responsável",
        isEspecial: true,
        isUrgencia: true,
        isEnderecoDaRota: false,
        diaLabel: MAPA_DIA_SEMANA[diaSemana]?.short || "",
      };
    }
  }

  // 2ª prioridade: Agenda recorrente por dia da semana + turno/sentido
  const agenda = Array.isArray(aluno.agendaEnderecos)
    ? aluno.agendaEnderecos
    : [];

  if (agenda.length > 0) {
    const doDia = agenda.filter((r) => {
      if (!r?.endereco) return false;
      const dias = Array.isArray(r.diasSemana)
        ? r.diasSemana.map(Number)
        : r.diaSemana !== undefined
          ? [Number(r.diaSemana)]
          : [];
      if (!dias.includes(diaSemana)) return false;

      const rTurno = String(regraTurnoSafe(r));
      if (turnoAlvo && rTurno !== "TODOS" && rTurno !== "AMBOS" && rTurno !== turnoAlvo) {
        return false;
      }
      const rSentido = String(r.sentido || "AMBOS").toUpperCase();
      return rSentido === sentidoAlvo || rSentido === "AMBOS";
    });

    const score = (r) => {
      let s = 0;
      if (turnoAlvo && regraTurnoSafe(r) === turnoAlvo) s += 4;
      if (String(r.sentido || "AMBOS").toUpperCase() === sentidoAlvo) s += 2;
      return s;
    };

    const exata = [...doDia].sort((a, b) => score(b) - score(a))[0] || null;

    if (exata) {
      return {
        endereco: exata.endereco,
        apelido: exata.apelido || null,
        isEspecial: true,
        isUrgencia: false,
        isEnderecoDaRota: false,
        diaLabel: MAPA_DIA_SEMANA[diaSemana]?.short || "",
      };
    }
  }

  // 3ª prioridade: Endereço específico desta rota em vinculosRotas
  if (rotaIdAlvo) {
    const v = extrairVinculosEfetivos(aluno).find(
      (item) => String(item.rotaId) === rotaIdAlvo,
    );
    if (v) {
      const endRota = ehVolta ? v.enderecoVolta : v.enderecoIda;
      if (endRota) {
        return {
          endereco: endRota,
          apelido: `Endereço específico desta rota`,
          isEspecial: true,
          isUrgencia: false,
          isEnderecoDaRota: true,
          diaLabel: MAPA_DIA_SEMANA[diaSemana]?.short || "",
        };
      }
    }
  }

  // 4ª prioridade: Endereço padrão do aluno
  const padrao = ehVolta
    ? aluno.enderecoDesembarque || aluno.enderecoEmbarque || ""
    : aluno.enderecoEmbarque || aluno.enderecoDesembarque || "";

  return {
    endereco: padrao,
    apelido: null,
    isEspecial: false,
    isUrgencia: false,
    isEnderecoDaRota: false,
    diaLabel: MAPA_DIA_SEMANA[diaSemana]?.short || "",
  };
};

const regraTurnoSafe = (r) => String(r?.turno || "TODOS").toUpperCase();

// Status com cor + ícone + rótulo distintos do botão primário (#F59E0B) e contraste >= 4.5:1
export const STATUS_MENSALIDADE = {
  PAGO: {
    value: "PAGO",
    label: "Pago",
    icon: "check-circle",
    bg: "#DCFCE7",
    color: "#166534",
    text: "#166534",
  },
  PENDENTE: {
    value: "PENDENTE",
    label: "Pendente",
    icon: "clock-outline",
    bg: "#FFEDD5",
    color: "#9A3412",
    text: "#9A3412",
  },
  ATRASADO: {
    value: "ATRASADO",
    label: "Atrasado",
    icon: "alert-circle",
    bg: "#FEE2E2",
    color: "#991B1B",
    text: "#991B1B",
  },
};

export const calcularDiasAtrasoLocal = (dataVencimento, status, hojeRef) => {
  if (status === "PAGO" || !dataVencimento) return 0;
  const hoje = hojeRef || hojeLocal();
  const venc = String(dataVencimento).split("T")[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(venc) || venc >= hoje) return 0;

  const [hy, hm, hd] = hoje.split("-").map(Number);
  const [vy, vm, vd] = venc.split("-").map(Number);
  const diffMs = Date.UTC(hy, hm - 1, hd) - Date.UTC(vy, vm - 1, vd);
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

export const resolverStatusMensalidade = (mensalidade, hojeRef) => {
  if (!mensalidade) return { status: "PENDENTE", diasAtraso: 0 };
  if (mensalidade.status === "PAGO") {
    return { status: "PAGO", diasAtraso: 0 };
  }
  const diasAtraso = calcularDiasAtrasoLocal(
    mensalidade.dataVencimento,
    mensalidade.status,
    hojeRef,
  );
  const status =
    diasAtraso > 0 || mensalidade.status === "ATRASADO"
      ? "ATRASADO"
      : "PENDENTE";
  return { status, diasAtraso };
};
