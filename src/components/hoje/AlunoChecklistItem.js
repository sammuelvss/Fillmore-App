import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Chip,
  Dialog,
  Portal,
  SegmentedButtons,
  Surface,
  Text,
  TextInput,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../../theme";
import {
  useAtualizarPresencaMutation,
  useCancelarViagemMutation,
  useCriarNotificacaoMutation,
  usePresencasQuery,
  useRegistrarPresencaMutation,
  useRemoverPresencaMutation,
  useRemoverViagemMutation,
  useViagensQuery,
} from "../../hooks/useOperacao";
import { useMensalidadesQuery } from "../../hooks/useMensalidades";
import { TIPO_AVISO_META } from "../operacao/helpers";
import {
  MODALIDADES,
  alunoVinculadoNaRota,
  formatarDiasRegraAgenda,
  modalidadeEfetivaDoAluno,
  resolverEnderecoDoDia,
  resolverStatusMensalidade,
  rotaOperaNaData,
} from "../../constants";
import { horaAtualLocal } from "../../utils/format";
import { abrirWhatsApp } from "../../utils/whatsapp";
import { mensagemVanChegando } from "../../utils/mensagens";
import { useAppStore } from "../../store/useAppStore";

export default function AlunoChecklistItem({
  aluno,
  rota = null,
  rotasDoMotorista = [],
  turno,
  sentido = "IDA",
  dataHoje,
  motoristaNome,
  onStatusChange,
  onAtrasoChange,
}) {
  const showSnackbar = useAppStore((s) => s.showSnackbar);
  const sentidoAtivo = String(sentido || "IDA").toUpperCase() === "VOLTA" ? "VOLTA" : "IDA";
  const ehVolta = sentidoAtivo === "VOLTA";

  const vincNestaRota = useMemo(
    () => (rota ? alunoVinculadoNaRota(aluno, rota.id) : null),
    [aluno, rota],
  );

  const modalidadeNaRota = useMemo(() => {
    if (vincNestaRota?.vinculado) {
      if (vincNestaRota.ida && vincNestaRota.volta) return "IDA_E_VOLTA";
      if (vincNestaRota.ida) return "APENAS_IDA";
      if (vincNestaRota.volta) return "APENAS_VOLTA";
    }
    return modalidadeEfetivaDoAluno(aluno);
  }, [vincNestaRota, aluno]);

  const modInfo = MODALIDADES[modalidadeNaRota] || MODALIDADES.IDA_E_VOLTA;

  // Calcula exatamente quais sentidos e turnos o aluno realmente tem programados hoje
  const programacaoHoje = useMemo(() => {
    const listaRotas =
      Array.isArray(rotasDoMotorista) && rotasDoMotorista.length > 0
        ? rotasDoMotorista
        : rota
          ? [rota]
          : [];

    let idaManha = false;
    let voltaManha = false;
    let idaTarde = false;
    let voltaTarde = false;

    for (const r of listaRotas) {
      if (!rotaOperaNaData(r, dataHoje)) continue;
      const v = alunoVinculadoNaRota(aluno, r.id, null, dataHoje);
      if (!v.vinculado) continue;
      if (r.turno === "TARDE") {
        if (v.ida) idaTarde = true;
        if (v.volta) voltaTarde = true;
      } else {
        if (v.ida) idaManha = true;
        if (v.volta) voltaManha = true;
      }
    }

    const idaNesteTurno = turno === "TARDE" ? idaTarde : idaManha;
    const voltaNesteTurno = turno === "TARDE" ? voltaTarde : voltaManha;
    const idaOutroTurno = turno === "TARDE" ? idaManha : idaTarde;
    const voltaOutroTurno = turno === "TARDE" ? voltaManha : voltaTarde;

    const temAmbosNesteTurno = idaNesteTurno && voltaNesteTurno;
    const ehParCruzadoEntreTurnos =
      (idaNesteTurno && !voltaNesteTurno && voltaOutroTurno && !idaOutroTurno) ||
      (!idaNesteTurno && voltaNesteTurno && idaOutroTurno && !voltaOutroTurno);

    const sentidoUnicoNesteTurno =
      idaNesteTurno && !voltaNesteTurno
        ? "IDA"
        : !idaNesteTurno && voltaNesteTurno
          ? "VOLTA"
          : sentidoAtivo;

    return {
      idaNesteTurno,
      voltaNesteTurno,
      idaOutroTurno,
      voltaOutroTurno,
      temAmbosNesteTurno,
      ehParCruzadoEntreTurnos,
      podeEscolherSentido: temAmbosNesteTurno || ehParCruzadoEntreTurnos,
      sentidoUnicoNesteTurno,
    };
  }, [rotasDoMotorista, rota, aluno, dataHoje, turno, sentidoAtivo]);

  const presencasQuery = usePresencasQuery(aluno?.id);
  const viagensQuery = useViagensQuery(aluno?.id);
  const mensalidadesQuery = useMensalidadesQuery(aluno?.id);

  const registrarPresenca = useRegistrarPresencaMutation();
  const atualizarPresenca = useAtualizarPresencaMutation();
  const removerPresenca = useRemoverPresencaMutation();
  const cancelarViagem = useCancelarViagemMutation();
  const removerViagem = useRemoverViagemMutation();
  const criarNotificacao = useCriarNotificacaoMutation();

  const [otimistaEmbarcou, setOtimistaEmbarcou] = useState(null);
  const [dialogAusencia, setDialogAusencia] = useState(false);
  const [sentidoAusencia, setSentidoAusencia] = useState(sentidoAtivo);
  const [motivoAusencia, setMotivoAusencia] = useState("");

  useEffect(() => {
    setSentidoAusencia(
      programacaoHoje.podeEscolherSentido
        ? sentidoAtivo
        : programacaoHoje.sentidoUnicoNesteTurno,
    );
  }, [
    sentidoAtivo,
    programacaoHoje.podeEscolherSentido,
    programacaoHoje.sentidoUnicoNesteTurno,
  ]);

  // Presença registrada para hoje no turno + sentido selecionados
  const presencaHoje = useMemo(() => {
    const lista = Array.isArray(presencasQuery.data) ? presencasQuery.data : [];
    return (
      lista.find((p) => {
        const pSentido = String(p.sentido || "IDA").toUpperCase();
        return (
          String(p.data).slice(0, 10) === dataHoje &&
          p.turno === turno &&
          pSentido === sentidoAtivo
        );
      }) || null
    );
  }, [presencasQuery.data, dataHoje, turno, sentidoAtivo]);

  // Viagens canceladas hoje neste turno (ou AMBOS)
  const registroViagemHoje = useMemo(() => {
    const lista = Array.isArray(viagensQuery.data) ? viagensQuery.data : [];
    return (
      lista.find(
        (v) =>
          String(v.data).slice(0, 10) === dataHoje &&
          (v.turnoCancelado === turno || v.turnoCancelado === "AMBOS"),
      ) || null
    );
  }, [viagensQuery.data, dataHoje, turno]);

  const sentidoCanceladoHoje = registroViagemHoje
    ? String(registroViagemHoje.sentidoCancelado || "AMBOS").toUpperCase()
    : null;

  const ausenteNesteSentido = Boolean(
    registroViagemHoje &&
      (sentidoCanceladoHoje === sentidoAtivo || sentidoCanceladoHoje === "AMBOS"),
  );

  const ausenteSoNoOutroSentido = Boolean(
    registroViagemHoje && !ausenteNesteSentido,
  );

  // Mensalidades em atraso deste aluno
  const atrasadasCount = useMemo(() => {
    const lista = Array.isArray(mensalidadesQuery.data)
      ? mensalidadesQuery.data
      : [];
    return lista.filter((m) => resolverStatusMensalidade(m).status === "ATRASADO")
      .length;
  }, [mensalidadesQuery.data]);

  useEffect(() => {
    setOtimistaEmbarcou(null);
  }, [presencaHoje?.id, presencaHoje?.embarcou, turno, sentidoAtivo, dataHoje]);

  const embarcouEfetivo =
    otimistaEmbarcou !== null
      ? otimistaEmbarcou
      : Boolean(presencaHoje?.embarcou);

  useEffect(() => {
    if (aluno?.id && onStatusChange) {
      onStatusChange(aluno.id, {
        embarcou: !ausenteNesteSentido && embarcouEfetivo,
        ausente: ausenteNesteSentido,
      });
    }
  }, [aluno?.id, embarcouEfetivo, ausenteNesteSentido, onStatusChange]);

  useEffect(() => {
    if (aluno?.id && onAtrasoChange) {
      onAtrasoChange(aluno.id, atrasadasCount);
    }
  }, [aluno?.id, atrasadasCount, onAtrasoChange]);

  const infoEnderecoHoje = useMemo(
    () => resolverEnderecoDoDia(aluno, dataHoje, sentidoAtivo, rota),
    [aluno, dataHoje, sentidoAtivo, rota],
  );

  const telefoneResponsavel =
    aluno?.telefoneContatoEntrega ||
    aluno?.responsavel?.usuario?.telefone ||
    "";

  const handleToggleEmbarque = async () => {
    const proximo = !embarcouEfetivo;
    const horario = horaAtualLocal();
    setOtimistaEmbarcou(proximo);
    const verboOk = ehVolta ? "Entrega" : "Embarque";

    try {
      if (!presencaHoje) {
        const criada = await registrarPresenca.mutateAsync({
          alunoId: aluno.id,
          data: {
            data: dataHoje,
            turno,
            sentido: sentidoAtivo,
            embarcou: proximo,
            horarioEmbarque: proximo ? horario : null,
          },
        });
        showSnackbar(
          proximo
            ? `${verboOk} de ${aluno.nome} registrado`
            : `Desmarcado para ${aluno.nome}`,
          "success",
          {
            label: "Desfazer",
            onPress: () => {
              setOtimistaEmbarcou(!proximo);
              if (criada?.id) {
                removerPresenca.mutate({
                  alunoId: aluno.id,
                  presencaId: criada.id,
                });
              }
            },
          },
        );
      } else {
        const estadoAnterior = Boolean(presencaHoje.embarcou);
        const horarioAnterior = presencaHoje.horarioEmbarque || null;
        await atualizarPresenca.mutateAsync({
          alunoId: aluno.id,
          presencaId: presencaHoje.id,
          data: {
            sentido: sentidoAtivo,
            embarcou: proximo,
            horarioEmbarque: proximo ? horario : null,
          },
        });
        showSnackbar(
          proximo
            ? `${verboOk} de ${aluno.nome} confirmado`
            : `${verboOk} de ${aluno.nome} desmarcado`,
          "success",
          {
            label: "Desfazer",
            onPress: () => {
              setOtimistaEmbarcou(estadoAnterior);
              atualizarPresenca.mutate({
                alunoId: aluno.id,
                presencaId: presencaHoje.id,
                data: {
                  embarcou: estadoAnterior,
                  horarioEmbarque: horarioAnterior,
                },
              });
            },
          },
        );
      }
    } catch {
      setOtimistaEmbarcou(null);
    }
  };

  const handleAvisarVanChegando = async () => {
    const textoNotif = ehVolta
      ? "A van está chegando para entregar o aluno no endereço combinado."
      : TIPO_AVISO_META?.VAN_CHEGANDO?.sugestao ||
        "A van está chegando ao ponto de embarque.";

    criarNotificacao.mutate({
      alunoId: aluno.id,
      data: {
        tipo: "VAN_CHEGANDO",
        mensagem: textoNotif,
      },
    });

    await abrirWhatsApp(
      telefoneResponsavel,
      mensagemVanChegando({
        alunoId: aluno.id,
        alunoNome: aluno.nome,
        turno,
        sentido: sentidoAtivo,
        motoristaNome,
      }),
    );
  };

  const handleConfirmarAusencia = async () => {
    const motivoLimpo = motivoAusencia.trim() || undefined;
    const sentidoParaSalvar = programacaoHoje.podeEscolherSentido
      ? sentidoAusencia
      : programacaoHoje.sentidoUnicoNesteTurno;
    setDialogAusencia(false);
    setMotivoAusencia("");

    let turnoParaSalvar = turno;
    if (sentidoParaSalvar === "AMBOS") {
      turnoParaSalvar = "AMBOS";
    } else if (
      sentidoParaSalvar === "IDA" &&
      !programacaoHoje.idaNesteTurno &&
      programacaoHoje.idaOutroTurno
    ) {
      turnoParaSalvar = turno === "MANHA" ? "TARDE" : "MANHA";
    } else if (
      sentidoParaSalvar === "VOLTA" &&
      !programacaoHoje.voltaNesteTurno &&
      programacaoHoje.voltaOutroTurno
    ) {
      turnoParaSalvar = turno === "MANHA" ? "TARDE" : "MANHA";
    }

    try {
      const criada = await cancelarViagem.mutateAsync({
        alunoId: aluno.id,
        data: {
          data: dataHoje,
          turnoCancelado: turnoParaSalvar,
          sentidoCancelado: sentidoParaSalvar,
          motivoCancelamento: motivoLimpo,
        },
      });
      if (criada?.id) {
        const desc =
          sentidoParaSalvar === "IDA"
            ? "só na ida"
            : sentidoParaSalvar === "VOLTA"
              ? "só na volta"
              : "na ida e na volta";
        showSnackbar(`${aluno.nome} ausente hoje (${desc})`, "info", {
          label: "Desfazer",
          onPress: () =>
            removerViagem.mutate({
              alunoId: aluno.id,
              viagemId: criada.id,
            }),
        });
      }
    } catch {
      // Snackbar de erro já tratado pelo hook
    }
  };

  const handleReativarViagem = () => {
    if (!registroViagemHoje?.id) return;
    removerViagem.mutate({
      alunoId: aluno.id,
      viagemId: registroViagemHoje.id,
    });
  };

  const mutandoPresenca =
    registrarPresenca.isPending ||
    atualizarPresenca.isPending ||
    removerPresenca.isPending;

  const textoBadgeAusente =
    sentidoCanceladoHoje === "IDA"
      ? "Não vai na Ida"
      : sentidoCanceladoHoje === "VOLTA"
        ? "Não vai na Volta"
        : "Não vai hoje";

  return (
    <Surface
      style={[
        styles.card,
        ausenteNesteSentido && styles.cardAusente,
        !ausenteNesteSentido && embarcouEfetivo && styles.cardEmbarcou,
      ]}
      elevation={1}
    >
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.nameBadgesRow}>
            <Text
              variant="titleMedium"
              style={[styles.nome, ausenteNesteSentido && styles.nomeAusente]}
            >
              {aluno.nome}
            </Text>
            {modalidadeNaRota !== "IDA_E_VOLTA" ? (
              <Chip
                compact
                style={{ backgroundColor: modInfo.bg }}
                textStyle={{
                  color: modInfo.text,
                  fontSize: 10,
                  fontWeight: "800",
                }}
              >
                {modInfo.shortLabel}
              </Chip>
            ) : null}
            {Array.isArray(vincNestaRota?.diasSemana) &&
            vincNestaRota.diasSemana.length > 0 ? (
              <Chip
                compact
                style={{ backgroundColor: "#F1F5F9" }}
                textStyle={{
                  color: colors.secondary,
                  fontSize: 10,
                  fontWeight: "800",
                }}
              >
                {formatarDiasRegraAgenda(vincNestaRota.diasSemana)}
              </Chip>
            ) : null}
          </View>
          <Text variant="bodySmall" style={styles.escola}>
            {aluno.escola}
          </Text>

          {infoEnderecoHoje.isEspecial ? (
            <View
              style={[
                styles.especialBox,
                infoEnderecoHoje.isUrgencia && styles.urgenciaBox,
                infoEnderecoHoje.isEnderecoDaRota && styles.daRotaBox,
              ]}
            >
              <Text
                variant="labelSmall"
                style={[
                  styles.especialTag,
                  infoEnderecoHoje.isUrgencia && styles.urgenciaTag,
                  infoEnderecoHoje.isEnderecoDaRota && styles.daRotaTag,
                ]}
              >
                {infoEnderecoHoje.isUrgencia
                  ? `⚠️ ${infoEnderecoHoje.apelido}`
                  : infoEnderecoHoje.isEnderecoDaRota
                    ? `📍 Endereço específico desta rota`
                    : `📍 Hoje (${infoEnderecoHoje.diaLabel}): ${infoEnderecoHoje.apelido || "Endereço especial da semana"}`}
              </Text>
              <Text
                variant="bodySmall"
                style={styles.especialEndereco}
                numberOfLines={2}
              >
                {infoEnderecoHoje.endereco}
              </Text>
            </View>
          ) : infoEnderecoHoje.endereco ? (
            <Text variant="bodySmall" style={styles.endereco} numberOfLines={1}>
              {ehVolta ? "Entrega: " : "Busca: "}
              {infoEnderecoHoje.endereco}
            </Text>
          ) : null}
        </View>

        {ausenteNesteSentido ? (
          <Chip
            compact
            icon="calendar-remove"
            style={styles.ausenteChip}
            textStyle={styles.ausenteChipText}
          >
            {textoBadgeAusente}
          </Chip>
        ) : embarcouEfetivo ? (
          <Chip
            compact
            icon="check-circle"
            style={styles.embarcouChip}
            textStyle={styles.embarcouChipText}
          >
            {ehVolta ? "Entregue" : "Embarcou"}
            {presencaHoje?.horarioEmbarque
              ? ` • ${presencaHoje.horarioEmbarque}`
              : ""}
          </Chip>
        ) : null}
      </View>

      {ausenteSoNoOutroSentido ? (
        <View style={styles.outroSentidoNotice}>
          <MaterialCommunityIcons
            name="information-outline"
            size={15}
            color="#1E40AF"
          />
          <Text variant="labelSmall" style={styles.outroSentidoText}>
            Ausente apenas na {sentidoCanceladoHoje === "IDA" ? "Ida" : "Volta"}{" "}
            hoje • Vai normalmente nesta {ehVolta ? "Volta" : "Ida"}
          </Text>
        </View>
      ) : null}

      {ausenteNesteSentido && registroViagemHoje?.motivoCancelamento ? (
        <Text variant="bodySmall" style={styles.motivoText}>
          Motivo: {registroViagemHoje.motivoCancelamento}
        </Text>
      ) : null}

      {ausenteNesteSentido ? (
        <View style={styles.actionsContainer}>
          <Button
            mode="outlined"
            icon="backup-restore"
            loading={removerViagem.isPending}
            disabled={removerViagem.isPending}
            onPress={handleReativarViagem}
            textColor={colors.secondary}
            contentStyle={styles.btnContent48}
            style={styles.fullWidthBtn}
          >
            Reativar aluno hoje
          </Button>
        </View>
      ) : (
        <View style={styles.actionsContainer}>
          <Button
            mode="contained"
            icon={
              embarcouEfetivo
                ? "check-circle"
                : "checkbox-blank-circle-outline"
            }
            loading={mutandoPresenca}
            disabled={mutandoPresenca}
            onPress={handleToggleEmbarque}
            buttonColor={embarcouEfetivo ? colors.success : colors.primary}
            textColor={embarcouEfetivo ? "#FFFFFF" : colors.text}
            contentStyle={styles.btnContent48}
            labelStyle={styles.embarcouBtnLabel}
            style={styles.embarcouBtn}
          >
            {embarcouEfetivo
              ? `${ehVolta ? "Entregue" : "Embarcado"} (desmarcar)`
              : ehVolta
                ? "Confirmar entrega"
                : "Embarcou"}
          </Button>

          <View style={styles.secondaryActionsRow}>
            <Button
              mode="outlined"
              icon="whatsapp"
              loading={criarNotificacao.isPending}
              disabled={criarNotificacao.isPending}
              onPress={handleAvisarVanChegando}
              textColor="#166534"
              contentStyle={styles.btnContent48}
              labelStyle={styles.secondaryBtnLabel}
              style={styles.whatsBtn}
            >
              Van chegando
            </Button>

            <Button
              mode="outlined"
              icon="calendar-remove-outline"
              disabled={cancelarViagem.isPending}
              onPress={() => {
                setSentidoAusencia(
                  programacaoHoje.podeEscolherSentido
                    ? sentidoAtivo
                    : programacaoHoje.sentidoUnicoNesteTurno,
                );
                setDialogAusencia(true);
              }}
              textColor={colors.textSecondary}
              contentStyle={styles.btnContent48}
              labelStyle={styles.secondaryBtnLabel}
              style={styles.ausenteBtn}
            >
              Não vai hoje
            </Button>
          </View>
        </View>
      )}

      <Portal>
        <Dialog
          visible={dialogAusencia}
          onDismiss={() => setDialogAusencia(false)}
          style={styles.dialog}
        >
          <Dialog.Title>{aluno.nome} não vai hoje?</Dialog.Title>
          <Dialog.Content>
            {programacaoHoje.podeEscolherSentido ? (
              <>
                <Text variant="bodyMedium" style={styles.dialogDesc}>
                  Escolha se a ausência vale apenas para um sentido ou para a
                  ida e a volta de hoje:
                </Text>
                <SegmentedButtons
                  value={sentidoAusencia}
                  onValueChange={setSentidoAusencia}
                  density="small"
                  buttons={[
                    { value: "IDA", label: "Só na Ida" },
                    { value: "VOLTA", label: "Só na Volta" },
                    { value: "AMBOS", label: "Ida e Volta" },
                  ]}
                  style={{ marginBottom: 12 }}
                />
              </>
            ) : (
              <Text variant="bodyMedium" style={styles.dialogDesc}>
                Confirmar ausência de {aluno.nome} na{" "}
                {programacaoHoje.sentidoUnicoNesteTurno === "VOLTA"
                  ? "Volta"
                  : "Ida"}{" "}
                desta rota hoje?
              </Text>
            )}

            <TextInput
              label="Motivo (opcional)"
              placeholder="Ex.: Pai leva na ida / Consulta médica"
              mode="outlined"
              maxLength={180}
              value={motivoAusencia}
              onChangeText={setMotivoAusencia}
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setDialogAusencia(false)}
              contentStyle={styles.btnContent48}
            >
              Voltar
            </Button>
            <Button
              mode="contained"
              buttonColor={colors.error}
              textColor="#FFFFFF"
              loading={cancelarViagem.isPending}
              disabled={cancelarViagem.isPending}
              onPress={handleConfirmarAusencia}
              contentStyle={styles.btnContent48}
            >
              Confirmar ausência
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  cardEmbarcou: {
    borderColor: colors.success,
    backgroundColor: "#F0FDF4",
  },
  cardAusente: {
    opacity: 0.65,
    backgroundColor: colors.surfaceVariant,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  nameBadgesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  nome: {
    fontWeight: "800",
    color: colors.text,
  },
  nomeAusente: {
    textDecorationLine: "line-through",
    color: colors.textSecondary,
  },
  escola: {
    color: colors.textSecondary,
    marginTop: 2,
  },
  endereco: {
    color: colors.textSecondary,
    marginTop: 2,
  },
  especialBox: {
    marginTop: 6,
    backgroundColor: "#EFF6FF",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  especialTag: {
    color: "#1E40AF",
    fontWeight: "800",
  },
  urgenciaBox: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FDBA74",
  },
  urgenciaTag: {
    color: "#9A3412",
  },
  daRotaBox: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  daRotaTag: {
    color: "#3730A3",
  },
  especialEndereco: {
    color: colors.text,
    fontWeight: "600",
    marginTop: 1,
  },
  outroSentidoNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  outroSentidoText: {
    color: "#1E40AF",
    fontWeight: "700",
    flex: 1,
  },
  embarcouChip: {
    backgroundColor: "#DCFCE7",
  },
  embarcouChipText: {
    color: "#166534",
    fontWeight: "800",
    fontSize: 12,
  },
  ausenteChip: {
    backgroundColor: colors.errorLight,
  },
  ausenteChipText: {
    color: "#991B1B",
    fontWeight: "800",
    fontSize: 12,
  },
  motivoText: {
    color: colors.textSecondary,
    fontStyle: "italic",
  },
  actionsContainer: {
    gap: 8,
    marginTop: 2,
  },
  embarcouBtn: {
    width: "100%",
    borderRadius: 12,
  },
  embarcouBtnLabel: {
    fontWeight: "800",
    fontSize: 15,
  },
  secondaryActionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  whatsBtn: {
    flex: 1,
    borderRadius: 12,
    borderColor: "#166534",
  },
  ausenteBtn: {
    flex: 1,
    borderRadius: 12,
    borderColor: colors.border,
  },
  secondaryBtnLabel: {
    fontWeight: "700",
    fontSize: 13,
  },
  fullWidthBtn: {
    width: "100%",
    borderRadius: 12,
  },
  btnContent48: {
    minHeight: 48,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 16,
  },
  dialogDesc: {
    color: colors.textSecondary,
    marginBottom: 12,
  },
});
