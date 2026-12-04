import { formatarDataBR, formatarMoeda } from "./format";

// Modelos de mensagem pré-preenchidos na linguagem do motorista

export const primeiroNome = (nomeCompleto) =>
  String(nomeCompleto || "aluno")
    .trim()
    .split(/\s+/)[0];

// Monta link HTTPS clicável no WhatsApp (GitHub Pages oficial do repositório) que abre a página web de cancelamento do responsável no navegador do celular (sem instalar o app)
export const montarLinkCancelamentoWeb = ({
  alunoId,
  alunoNome,
  turno = "MANHA",
  sentido = "AMBOS",
} = {}) => {
  if (!alunoId) return "";
  const nomeCurto = encodeURIComponent(primeiroNome(alunoNome));
  const turnoLimpo = encodeURIComponent(String(turno || "MANHA").toUpperCase());
  const sentidoLimpo = encodeURIComponent(String(sentido || "AMBOS").toUpperCase());
  return `https://sammuelvss.github.io/Fillmore-App/cancelar.html?a=${encodeURIComponent(String(alunoId))}&n=${nomeCurto}&t=${turnoLimpo}&s=${sentidoLimpo}`;
};

export const mensagemVanChegando = ({
  alunoId,
  alunoNome,
  turno,
  sentido = "IDA",
  motoristaNome,
} = {}) => {
  const aluno = primeiroNome(alunoNome);
  const motorista = motoristaNome ? ` (${motoristaNome})` : "";
  const ehVolta = String(sentido || "IDA").toUpperCase() === "VOLTA";
  const link = montarLinkCancelamentoWeb({ alunoId, alunoNome, turno, sentido });
  const blocoLink = link
    ? `\n\nCaso ${aluno} não vá nesta viagem hoje, toque neste link para avisar e atualizar a rota do motorista automaticamente:\n${link}`
    : "";
  if (ehVolta) {
    return `Olá! A van escolar${motorista} está chegando para entregar ${aluno} no endereço combinado.${blocoLink}`;
  }
  return `Olá! A van escolar${motorista} está chegando para buscar ${aluno}. Por favor, aguarde no ponto combinado.${blocoLink}`;
};

export const mensagemInicioRota = ({
  alunoId,
  alunoNome,
  rotaNome,
  turno,
  sentido = "IDA",
  motoristaNome,
} = {}) => {
  const aluno = primeiroNome(alunoNome);
  const motorista = motoristaNome ? ` (${motoristaNome})` : "";
  const turnoTexto = turno === "TARDE" ? "da tarde" : "da manhã";
  const ehVolta = String(sentido || "IDA").toUpperCase() === "VOLTA";
  const sentidoTexto = ehVolta ? "de volta (entrega)" : "de ida (busca)";
  const rotaTexto = rotaNome ? ` "${rotaNome}"` : "";
  const link = montarLinkCancelamentoWeb({ alunoId, alunoNome, turno, sentido });
  const blocoLink = link
    ? `\n\nCaso ${aluno} não vá hoje, toque neste link para avisar (só ida, só volta ou dia todo) e atualizar a rota automaticamente:\n${link}`
    : "";
  return `Olá! A van escolar${motorista} acabou de iniciar o trajeto ${sentidoTexto} da rota ${turnoTexto}${rotaTexto} para ${aluno}.${blocoLink}`;
};

export const mensagemCobrancaPix = ({
  alunoNome,
  mesReferencia,
  anoReferencia,
  valor,
  dataVencimento,
  dataVencimentoBR,
  chavePix,
  titularPix,
} = {}) => {
  const aluno = primeiroNome(alunoNome);
  const mes = mesReferencia ? String(mesReferencia).padStart(2, "0") : "";
  const ref = mes && anoReferencia ? ` referente a ${mes}/${anoReferencia}` : "";
  const valorFmt =
    typeof valor === "string" && valor.includes("R$")
      ? valor
      : formatarMoeda(valor);
  const vencFmt =
    dataVencimentoBR ||
    (dataVencimento ? formatarDataBR(dataVencimento) : "—");
  const pixTexto = chavePix
    ? `\n\nChave Pix: ${chavePix}${titularPix ? ` (${titularPix})` : ""}`
    : "";

  return `Olá! Passando para lembrar da mensalidade do transporte escolar de ${aluno}${ref}, no valor de ${valorFmt} (vencimento em ${vencFmt}).${pixTexto}\n\nQualquer dúvida, estou à disposição!`;
};

export const mensagemContatoResponsavel = ({
  alunoNome,
  motoristaNome,
} = {}) => {
  const aluno = primeiroNome(alunoNome);
  const motorista = motoristaNome ? `, motorista ${motoristaNome}` : "";
  return `Olá! Aqui é do transporte escolar Fillmore${motorista}, falando sobre ${aluno}.`;
};
