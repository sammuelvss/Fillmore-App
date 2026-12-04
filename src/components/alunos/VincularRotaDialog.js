import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  Button,
  Chip,
  Dialog,
  HelperText,
  Portal,
  SegmentedButtons,
  Surface,
  Switch,
  Text,
  TextInput,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../../theme";
import {
  DIAS_SEMANA,
  extrairVinculosEfetivos,
  formatarDiasRotaCurto,
  normalizarDiasRota,
} from "../../constants";
import { useVincularAlunoRotaMutation } from "../../hooks/useAlunos";
import { geocodificarEndereco } from "../../utils/geocoding";

/**
 * Modal/Dialog para vincular um aluno a uma ou mais rotas escolares (`POST /rotas/:rotaId/alunos`).
 * - Sentido livre por rota (`Ida e Volta`, `Só Ida` ou `Só Volta`), usando o cadastro geral apenas como sugestão inicial.
 * - Permite restringir opcionalmente os dias da semana daquele aluno dentro dos dias em que a rota opera.
 * - Permite opcionalmente configurar endereços específicos só para aquela rota (ex.: Tarde -> Curso).
 */
export default function VincularRotaDialog({
  visible,
  aluno,
  rotas = [],
  rotaInicialId = null,
  capacidadePadrao = 15,
  onDismiss,
  onLotacaoConflito,
}) {
  const [rotaId, setRotaId] = useState("");
  const [tipoTrajeto, setTipoTrajeto] = useState("AMBOS");
  const [restringirDiasAluno, setRestringirDiasAluno] = useState(false);
  const [diasSelecionadosAluno, setDiasSelecionadosAluno] = useState([]);
  const [usarEnderecosDaRota, setUsarEnderecosDaRota] = useState(false);
  const [enderecoIdaRota, setEnderecoIdaRota] = useState("");
  const [enderecoVoltaRota, setEnderecoVoltaRota] = useState("");
  const [geocodificando, setGeocodificando] = useState(false);
  const [localError, setLocalError] = useState("");

  const vincularMutation = useVincularAlunoRotaMutation();
  const modalidadeSugerida = aluno?.modalidade || "IDA_E_VOLTA";

  const vinculosAluno = useMemo(
    () => extrairVinculosEfetivos(aluno),
    [aluno],
  );

  const rotaSelecionada = useMemo(
    () => rotas.find((r) => String(r.id) === String(rotaId)) || null,
    [rotas, rotaId],
  );

  const diasDaRotaSelecionada = useMemo(
    () => normalizarDiasRota(rotaSelecionada?.diasSemana, true),
    [rotaSelecionada],
  );

  const getOcupacaoRota = (rota) => {
    if (!rota) {
      return {
        ida: 0,
        volta: 0,
        max: capacidadePadrao || 15,
        lotadaIda: false,
        lotadaVolta: false,
      };
    }
    const ida = Array.isArray(rota.alunosIda) ? rota.alunosIda.length : 0;
    const volta = Array.isArray(rota.alunosVolta) ? rota.alunosVolta.length : 0;
    const max = rota.motorista?.capacidadeVan || capacidadePadrao || 15;
    return {
      ida,
      volta,
      max,
      lotadaIda: ida >= max,
      lotadaVolta: volta >= max,
    };
  };

  const trajetoSugeridoInicial = (mod) => {
    if (mod === "APENAS_IDA") return "IDA";
    if (mod === "APENAS_VOLTA") return "VOLTA";
    return "AMBOS";
  };

  const carregarEstadoDaRota = (rotaAlvo) => {
    if (!rotaAlvo) return;
    const diasRota = normalizarDiasRota(rotaAlvo.diasSemana, true);
    const vinculoExistente = vinculosAluno.find(
      (v) => String(v.rotaId) === String(rotaAlvo.id),
    );
    if (vinculoExistente) {
      if (vinculoExistente.ida && vinculoExistente.volta) setTipoTrajeto("AMBOS");
      else if (vinculoExistente.ida) setTipoTrajeto("IDA");
      else setTipoTrajeto("VOLTA");

      const temDiasRestritos =
        Array.isArray(vinculoExistente.diasSemana) &&
        vinculoExistente.diasSemana.length > 0 &&
        vinculoExistente.diasSemana.length < diasRota.length;
      setRestringirDiasAluno(temDiasRestritos);
      setDiasSelecionadosAluno(
        temDiasRestritos ? vinculoExistente.diasSemana : diasRota,
      );

      const temEndEspecial = Boolean(
        vinculoExistente.enderecoIda || vinculoExistente.enderecoVolta,
      );
      setUsarEnderecosDaRota(temEndEspecial);
      setEnderecoIdaRota(vinculoExistente.enderecoIda || "");
      setEnderecoVoltaRota(vinculoExistente.enderecoVolta || "");
    } else {
      setTipoTrajeto(trajetoSugeridoInicial(modalidadeSugerida));
      setRestringirDiasAluno(false);
      setDiasSelecionadosAluno(diasRota);
      setUsarEnderecosDaRota(false);
      setEnderecoIdaRota("");
      setEnderecoVoltaRota("");
    }
  };

  useEffect(() => {
    if (!visible) return;
    setLocalError("");

    const primeiroVinculoId = vinculosAluno[0]?.rotaId;
    const inicial =
      rotas.find((r) => String(r.id) === String(rotaInicialId)) ||
      rotas.find((r) => String(r.id) === String(primeiroVinculoId)) ||
      rotas[0] ||
      null;

    if (inicial) {
      setRotaId(inicial.id);
      carregarEstadoDaRota(inicial);
    } else {
      setRotaId("");
      setTipoTrajeto(trajetoSugeridoInicial(modalidadeSugerida));
      setRestringirDiasAluno(false);
      setDiasSelecionadosAluno([]);
      setUsarEnderecosDaRota(false);
      setEnderecoIdaRota("");
      setEnderecoVoltaRota("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rotaInicialId, rotas, modalidadeSugerida, aluno?.id]);

  const handleSelecionarRota = (r) => {
    setRotaId(r.id);
    setLocalError("");
    carregarEstadoDaRota(r);
  };

  const toggleDiaAluno = (diaVal) => {
    setDiasSelecionadosAluno((prev) =>
      prev.includes(diaVal)
        ? prev.filter((d) => d !== diaVal)
        : [...prev, diaVal].sort((a, b) => a - b),
    );
    if (localError) setLocalError("");
  };

  const ocupacaoAtual = getOcupacaoRota(rotaSelecionada);
  const vinculoSelecionado = vinculosAluno.find(
    (v) => String(v.rotaId) === String(rotaSelecionada?.id),
  );
  const jaNaIda = Boolean(vinculoSelecionado?.ida);
  const jaNaVolta = Boolean(vinculoSelecionado?.volta);

  const bloqueadoLotacao = useMemo(() => {
    if (!rotaSelecionada) return false;
    const vaiIda = tipoTrajeto === "IDA" || tipoTrajeto === "AMBOS";
    const vaiVolta = tipoTrajeto === "VOLTA" || tipoTrajeto === "AMBOS";
    if (vaiIda && ocupacaoAtual.lotadaIda && !jaNaIda) return true;
    if (vaiVolta && ocupacaoAtual.lotadaVolta && !jaNaVolta) return true;
    return false;
  }, [rotaSelecionada, tipoTrajeto, ocupacaoAtual, jaNaIda, jaNaVolta]);

  const handleConfirm = async () => {
    if (!aluno?.id || !rotaId) {
      setLocalError("Selecione uma rota para vincular o aluno.");
      return;
    }

    if (restringirDiasAluno && diasSelecionadosAluno.length === 0) {
      setLocalError("Selecione pelo menos um dia da semana para o aluno nesta rota.");
      return;
    }

    if (bloqueadoLotacao) {
      setLocalError(
        "A van já atingiu a capacidade máxima no sentido escolhido para esta rota.",
      );
      return;
    }

    setLocalError("");
    const vaiIda = tipoTrajeto === "IDA" || tipoTrajeto === "AMBOS";
    const vaiVolta = tipoTrajeto === "VOLTA" || tipoTrajeto === "AMBOS";

    let endIdaFinal = null;
    let latIdaFinal = null;
    let lngIdaFinal = null;
    let endVoltaFinal = null;
    let latVoltaFinal = null;
    let lngVoltaFinal = null;

    setGeocodificando(true);
    try {
      if (usarEnderecosDaRota) {
        if (vaiIda && enderecoIdaRota.trim()) {
          endIdaFinal = enderecoIdaRota.trim();
          const mesmoAnterior =
            vinculoSelecionado?.enderecoIda === endIdaFinal &&
            vinculoSelecionado?.latitudeIda != null &&
            vinculoSelecionado?.longitudeIda != null;
          if (mesmoAnterior) {
            latIdaFinal = vinculoSelecionado.latitudeIda;
            lngIdaFinal = vinculoSelecionado.longitudeIda;
          } else {
            const geo = await geocodificarEndereco(endIdaFinal);
            latIdaFinal = geo?.latitude ?? null;
            lngIdaFinal = geo?.longitude ?? null;
          }
        }
        if (vaiVolta && enderecoVoltaRota.trim()) {
          endVoltaFinal = enderecoVoltaRota.trim();
          const mesmoAnterior =
            vinculoSelecionado?.enderecoVolta === endVoltaFinal &&
            vinculoSelecionado?.latitudeVolta != null &&
            vinculoSelecionado?.longitudeVolta != null;
          if (mesmoAnterior) {
            latVoltaFinal = vinculoSelecionado.latitudeVolta;
            lngVoltaFinal = vinculoSelecionado.longitudeVolta;
          } else {
            const geo = await geocodificarEndereco(endVoltaFinal);
            latVoltaFinal = geo?.latitude ?? null;
            lngVoltaFinal = geo?.longitude ?? null;
          }
        }
      }

      const diasPayload = restringirDiasAluno
        ? diasSelecionadosAluno.filter((d) => diasDaRotaSelecionada.includes(d))
        : null;

      await vincularMutation.mutateAsync({
        rotaId,
        alunoId: aluno.id,
        tipoTrajeto,
        diasSemana: diasPayload,
        enderecoIda: endIdaFinal,
        latitudeIda: latIdaFinal,
        longitudeIda: lngIdaFinal,
        enderecoVolta: endVoltaFinal,
        latitudeVolta: latVoltaFinal,
        longitudeVolta: lngVoltaFinal,
      });
      onDismiss && onDismiss();
    } catch (error) {
      if (error?.response?.status === 409) {
        onDismiss && onDismiss();
        onLotacaoConflito &&
          onLotacaoConflito({
            message:
              error.friendlyMessage ||
              "Capacidade máxima da van para esta rota foi atingida.",
            rota: rotaSelecionada,
            aluno,
          });
      } else {
        setLocalError(
          error.friendlyMessage || "Não foi possível vincular o aluno à rota.",
        );
      }
    } finally {
      setGeocodificando(false);
    }
  };

  const busy = geocodificando || vincularMutation.isPending;

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>Vincular Aluno à Rota</Dialog.Title>
        <Dialog.Content>
          <ScrollView style={{ maxHeight: 470 }} keyboardShouldPersistTaps="handled">
            <Text variant="bodyMedium" style={styles.alunoHeader}>
              Aluno(a): <Text style={styles.bold}>{aluno?.nome || "Aluno"}</Text>
            </Text>

            {rotas.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="map-marker-off-outline"
                  size={24}
                  color={colors.warning}
                />
                <Text variant="bodySmall" style={styles.emptyText}>
                  Nenhuma rota cadastrada. Crie uma rota na aba &quot;Rotas&quot;
                  antes de vincular alunos.
                </Text>
              </View>
            ) : (
              <>
                <Text variant="labelMedium" style={styles.label}>
                  1. Escolha a Rota Escolar:
                </Text>
                <ScrollView
                  style={styles.rotasScroll}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.rotasList}>
                    {rotas.map((r) => {
                      const selected = String(r.id) === String(rotaId);
                      const oc = getOcupacaoRota(r);
                      const jaVinculadoAqui = vinculosAluno.some(
                        (v) => String(v.rotaId) === String(r.id),
                      );
                      return (
                        <Chip
                          key={r.id}
                          selected={selected}
                          icon={
                            jaVinculadoAqui
                              ? "check-circle"
                              : r.turno === "TARDE"
                                ? "weather-sunset"
                                : "weather-sunny"
                          }
                          onPress={() => handleSelecionarRota(r)}
                          style={[
                            styles.rotaChip,
                            selected && styles.rotaChipSelected,
                          ]}
                          textStyle={[
                            styles.rotaChipText,
                            selected && styles.rotaChipTextSelected,
                          ]}
                        >
                          {jaVinculadoAqui ? "✓ " : ""}
                          {r.nome} ({r.turno === "MANHA" ? "Manhã" : "Tarde"} •{" "}
                          {formatarDiasRotaCurto(r.diasSemana)})
                        </Chip>
                      );
                    })}
                  </View>
                </ScrollView>

                {rotaSelecionada ? (
                  <Surface
                    style={[
                      styles.capacityNotice,
                      bloqueadoLotacao
                        ? styles.capacityNoticeFull
                        : styles.capacityNoticeOpen,
                    ]}
                    elevation={0}
                  >
                    <MaterialCommunityIcons
                      name={bloqueadoLotacao ? "bus-alert" : "seat-passenger"}
                      size={18}
                      color={bloqueadoLotacao ? "#991B1B" : "#166534"}
                    />
                    <Text
                      variant="labelSmall"
                      style={{
                        flex: 1,
                        fontWeight: "700",
                        color: bloqueadoLotacao ? "#991B1B" : "#166534",
                      }}
                    >
                      Ida: {ocupacaoAtual.ida}/{ocupacaoAtual.max} • Volta:{" "}
                      {ocupacaoAtual.volta}/{ocupacaoAtual.max} • Dias:{" "}
                      {formatarDiasRotaCurto(rotaSelecionada.diasSemana)}
                    </Text>
                  </Surface>
                ) : null}

                <Text variant="labelMedium" style={styles.label}>
                  2. Sentido nesta rota (livre por rota):
                </Text>
                <SegmentedButtons
                  value={tipoTrajeto}
                  onValueChange={setTipoTrajeto}
                  density="small"
                  buttons={[
                    { value: "AMBOS", label: "Ida e Volta" },
                    { value: "IDA", label: "Só Ida" },
                    { value: "VOLTA", label: "Só Volta" },
                  ]}
                  style={styles.segmented}
                />

                {diasDaRotaSelecionada.length > 1 ? (
                  <>
                    <View style={styles.switchRow}>
                      <Text variant="bodySmall" style={styles.switchLabel}>
                        Vai apenas em alguns dias desta rota?
                      </Text>
                      <Switch
                        value={restringirDiasAluno}
                        onValueChange={(val) => {
                          setRestringirDiasAluno(val);
                          if (val && diasSelecionadosAluno.length === 0) {
                            setDiasSelecionadosAluno(diasDaRotaSelecionada);
                          }
                        }}
                        color={colors.primary}
                      />
                    </View>

                    {restringirDiasAluno ? (
                      <View style={styles.diasChipsWrap}>
                        {DIAS_SEMANA.filter((d) =>
                          diasDaRotaSelecionada.includes(d.value),
                        ).map((d) => {
                          const sel = diasSelecionadosAluno.includes(d.value);
                          return (
                            <Chip
                              key={d.value}
                              compact
                              selected={sel}
                              onPress={() => toggleDiaAluno(d.value)}
                              style={[
                                styles.diaChip,
                                sel && styles.diaChipSelected,
                              ]}
                              textStyle={
                                sel ? styles.diaChipTextSelected : undefined
                              }
                            >
                              {d.short}
                            </Chip>
                          );
                        })}
                      </View>
                    ) : null}
                  </>
                ) : null}

                <View style={styles.switchRow}>
                  <Text variant="bodySmall" style={styles.switchLabel}>
                    Usar endereço diferente só nesta rota?
                  </Text>
                  <Switch
                    value={usarEnderecosDaRota}
                    onValueChange={setUsarEnderecosDaRota}
                    color={colors.primary}
                  />
                </View>

                {usarEnderecosDaRota ? (
                  <View style={styles.customAddrBox}>
                    {tipoTrajeto === "IDA" || tipoTrajeto === "AMBOS" ? (
                      <TextInput
                        label="Endereço de Ida só nesta rota"
                        placeholder="Vazio = usa endereço padrão"
                        mode="outlined"
                        dense
                        value={enderecoIdaRota}
                        onChangeText={setEnderecoIdaRota}
                        style={styles.input}
                      />
                    ) : null}
                    {tipoTrajeto === "VOLTA" || tipoTrajeto === "AMBOS" ? (
                      <TextInput
                        label="Endereço de Volta só nesta rota"
                        placeholder="Ex.: Curso na Rua X (vazio = padrão)"
                        mode="outlined"
                        dense
                        value={enderecoVoltaRota}
                        onChangeText={setEnderecoVoltaRota}
                        style={styles.input}
                      />
                    ) : null}
                  </View>
                ) : null}
              </>
            )}

            {localError ? (
              <HelperText type="error" visible style={styles.errorText}>
                {localError}
              </HelperText>
            ) : null}
          </ScrollView>
        </Dialog.Content>
        <Dialog.Actions>
          <Button
            onPress={onDismiss}
            disabled={busy}
            textColor={colors.textSecondary}
          >
            Cancelar
          </Button>
          <Button
            mode="contained"
            buttonColor={colors.primary}
            textColor={colors.text}
            loading={busy}
            disabled={busy || rotas.length === 0 || bloqueadoLotacao}
            onPress={handleConfirm}
          >
            {vinculoSelecionado ? "Salvar vínculo" : "Vincular"}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 18,
  },
  title: {
    fontWeight: "800",
    color: colors.secondary,
  },
  alunoHeader: {
    color: colors.text,
    marginBottom: 10,
  },
  bold: {
    fontWeight: "800",
    color: colors.secondary,
  },
  label: {
    color: colors.secondary,
    fontWeight: "700",
    marginBottom: 6,
    marginTop: 4,
  },
  rotasScroll: {
    maxHeight: 130,
    marginBottom: 10,
  },
  rotasList: {
    gap: 6,
  },
  rotaChip: {
    backgroundColor: colors.surfaceVariant,
    justifyContent: "flex-start",
  },
  rotaChipSelected: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryDark,
  },
  rotaChipText: {
    fontSize: 12,
    color: colors.text,
  },
  rotaChipTextSelected: {
    fontWeight: "700",
    color: colors.secondary,
  },
  capacityNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  capacityNoticeOpen: {
    backgroundColor: "#DCFCE7",
  },
  capacityNoticeFull: {
    backgroundColor: "#FEE2E2",
  },
  segmented: {
    marginBottom: 8,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginTop: 4,
    marginBottom: 8,
  },
  switchLabel: {
    flex: 1,
    color: colors.secondary,
    fontWeight: "700",
  },
  diasChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 8,
  },
  diaChip: {
    backgroundColor: colors.surfaceVariant,
  },
  diaChipSelected: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryDark,
  },
  diaChipTextSelected: {
    fontWeight: "800",
    color: colors.secondary,
  },
  customAddrBox: {
    gap: 8,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
  },
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    backgroundColor: colors.warningLight,
    borderRadius: 10,
  },
  emptyText: {
    flex: 1,
    color: "#9A3412",
  },
  errorText: {
    fontWeight: "700",
    marginTop: 4,
  },
});
