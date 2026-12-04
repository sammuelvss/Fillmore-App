import React, { useState } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  ActivityIndicator,
  Button,
  Chip,
  Dialog,
  Divider,
  Portal,
  Surface,
  Text,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { colors } from "../../../theme";
import {
  MODALIDADES,
  STATUS_MENSALIDADE,
  extrairVinculosEfetivos,
  formatarDiasRegraAgenda,
  formatarDiasRotaCurto,
  formatarSentidoRegra,
  formatarTurnoRegra,
  modalidadeEfetivaDoAluno,
  resolverStatusMensalidade,
} from "../../../constants";
import { formatarDataBR, formatarMoeda } from "../../../utils/format";
import { abrirWhatsApp } from "../../../utils/whatsapp";
import {
  mensagemCobrancaPix,
  mensagemContatoResponsavel,
} from "../../../utils/mensagens";
import { useAuthStore } from "../../../store/useAuthStore";
import { useAppStore } from "../../../store/useAppStore";
import {
  useAlunoDetailQuery,
  useDeleteAlunoMutation,
  useDesvincularAlunoRotaMutation,
} from "../../../hooks/useAlunos";
import { useRotasQuery } from "../../../hooks/useRotas";
import {
  useMensalidadesQuery,
  useRegistrarPagamentoMutation,
  useUpdateMensalidadeMutation,
} from "../../../hooks/useMensalidades";
import ErrorState from "../../../components/ErrorState";
import VincularRotaDialog from "../../../components/alunos/VincularRotaDialog";
import LotacaoConflitoDialog from "../../../components/alunos/LotacaoConflitoDialog";

/**
 * Detalhe do Aluno — Fase 4
 * Exibe:
 * - Dados do aluno, escola, modalidade e vencimento
 * - Endereços de embarque e desembarque (guarda compartilhada)
 * - Responsável com botões "WhatsApp" e "Ligar"
 * - Rotas vinculadas (Ida / Volta) com botão "Vincular a uma rota" (mostrando ocupação antes do vínculo)
 * - Mensalidades do aluno com status PAGO / PENDENTE / ATRASADO e "Registrar pagamento" com "Desfazer"
 */
export default function AlunoDetalheScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const alunoId = Array.isArray(params.id) ? params.id[0] : params.id;

  const user = useAuthStore((state) => state.user);
  const showSnackbar = useAppStore((state) => state.showSnackbar);
  const setAlunoAtivo = useAppStore((state) => state.setAlunoAtivo);

  const [vincularVisible, setVincularVisible] = useState(false);
  const [rotaInicialVinculoId, setRotaInicialVinculoId] = useState(null);
  const [lotacaoConflito, setLotacaoConflito] = useState(null);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [pagandoId, setPagandoId] = useState(null);
  const [desfazendoId, setDesfazendoId] = useState(null);

  const alunoQuery = useAlunoDetailQuery(alunoId);
  const rotasQuery = useRotasQuery();
  const mensalidadesQuery = useMensalidadesQuery(alunoId);

  const deleteAlunoMutation = useDeleteAlunoMutation();
  const desvincularMutation = useDesvincularAlunoRotaMutation();
  const registrarPagamentoMutation = useRegistrarPagamentoMutation();
  const updateMensalidadeMutation = useUpdateMensalidadeMutation();

  const aluno = alunoQuery.data;
  const rotas = Array.isArray(rotasQuery.data) ? rotasQuery.data : [];
  const mensalidades = Array.isArray(mensalidadesQuery.data)
    ? mensalidadesQuery.data
    : [];

  if (alunoQuery.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="bodyMedium" style={styles.loadingText}>
          Carregando detalhes do aluno...
        </Text>
      </View>
    );
  }

  if (alunoQuery.isError || !aluno) {
    return (
      <ErrorState
        message={
          alunoQuery.error?.friendlyMessage ||
          "Não foi possível carregar os dados deste aluno."
        }
        onRetry={alunoQuery.refetch}
      />
    );
  }

  const modKey = modalidadeEfetivaDoAluno(aluno);
  const mod = MODALIDADES[modKey] || MODALIDADES.IDA_E_VOLTA;
  const responsavelNome =
    aluno.responsavel?.usuario?.nome ||
    aluno.nomeContatoEntrega ||
    "Responsável";
  const responsavelTel =
    aluno.responsavel?.usuario?.telefone ||
    aluno.telefoneContatoEntrega ||
    "";
  const responsavelEmail = aluno.responsavel?.usuario?.email || "";

  const handleWhatsApp = async () => {
    const msg = mensagemContatoResponsavel({
      responsavelNome,
      alunoNome: aluno.nome,
      motoristaNome: user?.nome,
    });
    await abrirWhatsApp(responsavelTel, msg, (erroMsg) =>
      showSnackbar(erroMsg, "error"),
    );
  };

  const handleLigar = async () => {
    const digitos = String(responsavelTel).replace(/\D/g, "");
    if (!digitos) {
      showSnackbar("Telefone do responsável não cadastrado.", "error");
      return;
    }
    try {
      await Linking.openURL(`tel:${digitos}`);
    } catch {
      showSnackbar("Não foi possível iniciar a ligação.", "error");
    }
  };

  const handleRegistrarPagamento = async (fatura) => {
    setPagandoId(fatura.id);
    try {
      await registrarPagamentoMutation.mutateAsync({
        alunoId: aluno.id,
        mensalidadeId: fatura.id,
        dataPagamento: new Date().toISOString(),
      });
      showSnackbar("Pagamento registrado!", "success", {
        label: "Desfazer",
        onPress: () => handleDesfazerPagamento(fatura),
      });
    } catch (err) {
      showSnackbar(
        err?.friendlyMessage || "Não foi possível registrar o pagamento.",
        "error",
      );
    } finally {
      setPagandoId(null);
    }
  };

  const handleDesfazerPagamento = async (fatura) => {
    setDesfazendoId(fatura.id);
    try {
      await updateMensalidadeMutation.mutateAsync({
        alunoId: aluno.id,
        mensalidadeId: fatura.id,
        data: { status: "PENDENTE", dataPagamento: null },
      });
      showSnackbar("Pagamento desfeito! Fatura voltou para em aberto.", "info");
    } catch (err) {
      showSnackbar(
        err?.friendlyMessage || "Não foi possível desfazer o pagamento.",
        "error",
      );
    } finally {
      setDesfazendoId(null);
    }
  };

  const handleCobrarWhatsApp = async (fatura) => {
    const msg = mensagemCobrancaPix({
      responsavelNome,
      alunoNome: aluno.nome,
      mesReferencia: fatura.mesReferencia,
      anoReferencia: fatura.anoReferencia,
      valor: fatura.valor,
      dataVencimento: fatura.dataVencimento,
      chavePix: user?.motorista?.chavePix,
      titularPix: user?.motorista?.titularPix || user?.nome,
    });
    await abrirWhatsApp(responsavelTel, msg, (erroMsg) =>
      showSnackbar(erroMsg, "error"),
    );
  };

  const handleConfirmDelete = async () => {
    try {
      await deleteAlunoMutation.mutateAsync(aluno.id);
      setConfirmDeleteVisible(false);
      router.replace("/(tabs)/alunos");
    } catch {
      setConfirmDeleteVisible(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={
            alunoQuery.isRefetching || mensalidadesQuery.isRefetching
          }
          onRefresh={() => {
            alunoQuery.refetch();
            mensalidadesQuery.refetch();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* Card Principal do Aluno */}
      <Surface style={styles.heroCard} elevation={1}>
        <View style={styles.headerTopRow}>
          <Chip
            icon={mod.icon}
            compact
            style={[styles.modChip, { backgroundColor: mod.bg }]}
            textStyle={[styles.modChipText, { color: mod.text }]}
          >
            {mod.label}
          </Chip>

          {aluno.diaVencimentoMensalidade ? (
            <Chip
              icon="calendar-month-outline"
              compact
              style={styles.vencChip}
              textStyle={styles.vencChipText}
            >
              Venc. dia {aluno.diaVencimentoMensalidade}
            </Chip>
          ) : null}
        </View>

        <Text variant="headlineSmall" style={styles.alunoNome}>
          {aluno.nome}
        </Text>

        <View style={styles.escolaRow}>
          <MaterialCommunityIcons
            name="school-outline"
            size={18}
            color={colors.secondary}
          />
          <Text variant="bodyLarge" style={styles.escolaText}>
            {aluno.escola}
          </Text>
        </View>

        <View style={styles.actionsGrid}>
          <Button
            mode="contained"
            icon="bus-stop"
            onPress={() => {
              setRotaInicialVinculoId(null);
              setVincularVisible(true);
            }}
            buttonColor={colors.primary}
            textColor={colors.text}
            style={styles.primaryBtn}
            contentStyle={styles.primaryBtnContent}
            labelStyle={styles.primaryBtnLabel}
          >
            Vincular a uma rota
          </Button>

          <Button
            mode="outlined"
            icon="pencil-outline"
            onPress={() =>
              router.push({
                pathname: "/(tabs)/alunos/form",
                params: { id: aluno.id },
              })
            }
            textColor={colors.secondary}
            style={styles.editBtn}
            contentStyle={styles.secondaryBtnContent}
          >
            Editar dados do aluno
          </Button>
        </View>
      </Surface>

      {/* Responsável Legal & Contato */}
      <Surface style={styles.sectionCard} elevation={1}>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Responsável e Contato
        </Text>
        <Divider style={styles.divider} />

        <View style={styles.respInfoBox}>
          <MaterialCommunityIcons
            name="account-tie"
            size={26}
            color={colors.secondary}
          />
          <View style={{ flex: 1 }}>
            <Text variant="titleSmall" style={styles.respName}>
              {responsavelNome}
            </Text>
            <Text variant="bodySmall" style={styles.respMeta}>
              {responsavelTel || "Telefone não informado"}
              {responsavelEmail ? ` • ${responsavelEmail}` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.contactButtonsRow}>
          <Button
            mode="contained-tonal"
            icon="whatsapp"
            buttonColor="#DCFCE7"
            textColor="#166534"
            style={styles.contactBtn}
            contentStyle={styles.secondaryBtnContent}
            onPress={handleWhatsApp}
          >
            WhatsApp
          </Button>

          <Button
            mode="outlined"
            icon="phone-outline"
            textColor={colors.secondary}
            style={styles.contactBtn}
            contentStyle={styles.secondaryBtnContent}
            onPress={handleLigar}
          >
            Ligar
          </Button>
        </View>
      </Surface>

      {/* Endereços (Guarda Compartilhada) e Rotas */}
      <Surface style={styles.sectionCard} elevation={1}>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Endereços e Rotas Vinculadas
        </Text>
        <Divider style={styles.divider} />

        <View style={styles.addressBlock}>
          {modKey !== "APENAS_VOLTA" || Boolean(aluno.enderecoEmbarque) ? (
            <View style={styles.addressItem}>
              <MaterialCommunityIcons
                name="home-export-outline"
                size={20}
                color={colors.success}
              />
              <View style={{ flex: 1 }}>
                <Text variant="labelSmall" style={styles.addressLabel}>
                  ENDEREÇO PADRÃO DE IDA (BUSCA)
                </Text>
                <Text variant="bodyMedium" style={styles.addressValue}>
                  {aluno.enderecoEmbarque || "Não informado"}
                </Text>
              </View>
            </View>
          ) : null}

          {modKey !== "APENAS_IDA" || Boolean(aluno.enderecoDesembarque) ? (
            <View style={styles.addressItem}>
              <MaterialCommunityIcons
                name="home-import-outline"
                size={20}
                color={colors.info}
              />
              <View style={{ flex: 1 }}>
                <Text variant="labelSmall" style={styles.addressLabel}>
                  ENDEREÇO PADRÃO DE VOLTA (ENTREGA)
                </Text>
                <Text variant="bodyMedium" style={styles.addressValue}>
                  {aluno.enderecoDesembarque ||
                    aluno.enderecoEmbarque ||
                    "Não informado"}
                </Text>
              </View>
            </View>
          ) : null}

          {Array.isArray(aluno.agendaEnderecos) &&
          aluno.agendaEnderecos.length > 0 ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text variant="labelSmall" style={styles.addressLabel}>
                EXCEÇÕES POR DIA DA SEMANA (GUARDA COMPARTILHADA)
              </Text>
              {aluno.agendaEnderecos.map((regra) => (
                <View
                  key={regra.id}
                  style={{
                    backgroundColor: "#EFF6FF",
                    borderRadius: 10,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: "#BFDBFE",
                    gap: 2,
                  }}
                >
                  <Text
                    variant="labelSmall"
                    style={{ fontWeight: "800", color: "#1E40AF" }}
                  >
                    {formatarDiasRegraAgenda(regra.diasSemana)} •{" "}
                    {regra.turno && regra.turno !== "TODOS"
                      ? `${formatarTurnoRegra(regra.turno)} • `
                      : ""}
                    {formatarSentidoRegra(regra.sentido)}
                    {regra.apelido ? ` • ${regra.apelido}` : ""}
                  </Text>
                  <Text
                    variant="bodySmall"
                    style={{ color: colors.text, fontWeight: "600" }}
                  >
                    {regra.endereco}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <Divider style={styles.divider} />

        <View style={styles.rotasStatusList}>
          {(() => {
            const vinculos = extrairVinculosEfetivos(aluno);
            if (vinculos.length === 0) {
              return (
                <Text variant="bodySmall" style={{ color: colors.textSecondary }}>
                  Este aluno ainda não está vinculado a nenhuma rota escolar. Toque
                  em &quot;Vincular a uma rota&quot; acima.
                </Text>
              );
            }
            return vinculos.map((v) => {
              const rotaObj =
                rotas.find((r) => String(r.id) === String(v.rotaId)) ||
                (String(aluno.rotaIda?.id) === String(v.rotaId)
                  ? aluno.rotaIda
                  : null) ||
                (String(aluno.rotaVolta?.id) === String(v.rotaId)
                  ? aluno.rotaVolta
                  : null);
              const sentidoTexto =
                v.ida && v.volta
                  ? "Ida e Volta"
                  : v.ida
                    ? "Só Ida"
                    : "Só Volta";
              const diasTexto =
                Array.isArray(v.diasSemana) && v.diasSemana.length > 0
                  ? formatarDiasRegraAgenda(v.diasSemana)
                  : formatarDiasRotaCurto(rotaObj?.diasSemana);
              return (
                <View key={v.rotaId} style={styles.rotaStatusItem}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="labelSmall" style={styles.addressLabel}>
                      {rotaObj?.turno === "TARDE"
                        ? "TURNO DA TARDE"
                        : rotaObj?.turno === "MANHA"
                          ? "TURNO DA MANHÃ"
                          : "ROTA ESCOLAR"}{" "}
                      • {sentidoTexto.toUpperCase()} • {diasTexto}
                    </Text>
                    <Text variant="titleSmall" style={styles.rotaStatusName}>
                      {rotaObj?.nome || "Rota vinculada"}
                    </Text>
                    {v.enderecoIda ? (
                      <Text variant="labelSmall" style={{ color: "#4338CA", fontWeight: "700" }}>
                        📍 Ida nesta rota: {v.enderecoIda}
                      </Text>
                    ) : null}
                    {v.enderecoVolta ? (
                      <Text variant="labelSmall" style={{ color: "#4338CA", fontWeight: "700" }}>
                        📍 Volta nesta rota: {v.enderecoVolta}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <Button
                      mode="text"
                      compact
                      textColor={colors.secondary}
                      onPress={() => {
                        setRotaInicialVinculoId(v.rotaId);
                        setVincularVisible(true);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      mode="text"
                      compact
                      textColor={colors.error}
                      onPress={() =>
                        desvincularMutation.mutate({
                          rotaId: v.rotaId,
                          alunoId: aluno.id,
                        })
                      }
                    >
                      Desvincular
                    </Button>
                  </View>
                </View>
              );
            });
          })()}
        </View>
      </Surface>

      {/* Mensalidades do Aluno */}
      <Surface style={styles.sectionCard} elevation={1}>
        <View style={styles.sectionHeaderRow}>
          <Text variant="titleMedium" style={styles.sectionTitle}>
            Mensalidades ({mensalidades.length})
          </Text>
          <Button
            mode="text"
            compact
            icon="cash-multiple"
            textColor={colors.primaryDark}
            onPress={() => {
              setAlunoAtivo(aluno);
              router.push("/(tabs)/financeiro");
            }}
          >
            Ver no Financeiro
          </Button>
        </View>
        <Divider style={styles.divider} />

        {mensalidadesQuery.isLoading ? (
          <ActivityIndicator
            size="small"
            color={colors.primary}
            style={{ marginVertical: 14 }}
          />
        ) : mensalidades.length === 0 ? (
          <Text variant="bodyMedium" style={styles.emptyMensalidadesText}>
            Nenhuma mensalidade lançada para este aluno ainda.
          </Text>
        ) : (
          mensalidades.map((fatura, idx) => {
            const { status, diasAtraso } = resolverStatusMensalidade(fatura);
            const cfg =
              STATUS_MENSALIDADE[status] || STATUS_MENSALIDADE.PENDENTE;
            const isPago = status === "PAGO";

            return (
              <View
                key={fatura.id}
                style={[
                  styles.faturaItem,
                  idx < mensalidades.length - 1 && styles.faturaBorder,
                ]}
              >
                <View style={styles.faturaTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text variant="titleMedium" style={styles.faturaValor}>
                      {formatarMoeda(fatura.valor)}
                    </Text>
                    <Text variant="bodySmall" style={styles.faturaVenc}>
                      Ref. {String(fatura.mesReferencia).padStart(2, "0")}/
                      {fatura.anoReferencia} • Venc.{" "}
                      {formatarDataBR(fatura.dataVencimento)}
                      {diasAtraso > 0 ? ` (${diasAtraso}d em atraso)` : ""}
                    </Text>
                    {isPago && fatura.dataPagamento ? (
                      <Text variant="labelSmall" style={styles.pagoEmText}>
                        Pago em {formatarDataBR(fatura.dataPagamento)}
                      </Text>
                    ) : null}
                  </View>

                  <Chip
                    compact
                    icon={cfg.icon}
                    style={{ backgroundColor: cfg.bg }}
                    textStyle={{
                      color: cfg.text,
                      fontWeight: "800",
                      fontSize: 11,
                    }}
                  >
                    {cfg.label}
                  </Chip>
                </View>

                {!isPago ? (
                  <View style={styles.faturaActions}>
                    <Button
                      mode="contained-tonal"
                      icon="check-circle-outline"
                      buttonColor="#DCFCE7"
                      textColor="#166534"
                      style={styles.faturaActionBtn}
                      contentStyle={{ minHeight: 48 }}
                      labelStyle={{ fontWeight: "800" }}
                      loading={pagandoId === fatura.id}
                      disabled={pagandoId === fatura.id}
                      onPress={() => handleRegistrarPagamento(fatura)}
                    >
                      Registrar pagamento
                    </Button>
                    <Button
                      mode="outlined"
                      icon="whatsapp"
                      textColor={colors.secondary}
                      style={styles.faturaActionBtn}
                      contentStyle={{ minHeight: 48 }}
                      labelStyle={{ fontWeight: "700" }}
                      onPress={() => handleCobrarWhatsApp(fatura)}
                    >
                      Notificar
                    </Button>
                  </View>
                ) : (
                  <View style={styles.faturaActions}>
                    <Button
                      mode="outlined"
                      icon="undo-variant"
                      textColor="#9A3412"
                      style={styles.undoPayBtn}
                      contentStyle={{ minHeight: 48 }}
                      labelStyle={{ fontWeight: "800" }}
                      loading={desfazendoId === fatura.id}
                      disabled={desfazendoId === fatura.id}
                      onPress={() => handleDesfazerPagamento(fatura)}
                    >
                      Desfazer pagamento
                    </Button>
                  </View>
                )}
              </View>
            );
          })
        )}
      </Surface>

      {/* Excluir Aluno */}
      <Button
        mode="outlined"
        icon="trash-can-outline"
        textColor={colors.error}
        style={styles.deleteBtn}
        contentStyle={styles.secondaryBtnContent}
        onPress={() => setConfirmDeleteVisible(true)}
      >
        Excluir aluno
      </Button>

      <VincularRotaDialog
        visible={vincularVisible}
        aluno={aluno}
        rotas={rotas}
        rotaInicialId={rotaInicialVinculoId}
        capacidadePadrao={user?.motorista?.capacidadeVan || 15}
        onDismiss={() => {
          setVincularVisible(false);
          setRotaInicialVinculoId(null);
        }}
        onLotacaoConflito={(info) => setLotacaoConflito(info)}
      />

      <LotacaoConflitoDialog
        conflito={lotacaoConflito}
        onDismiss={() => setLotacaoConflito(null)}
        onGerenciarLotacao={() => router.push("/(tabs)/alunos/lotacao")}
      />

      <Portal>
        <Dialog
          visible={confirmDeleteVisible}
          onDismiss={() => setConfirmDeleteVisible(false)}
          style={styles.dialog}
        >
          <Dialog.Icon icon="alert-circle-outline" color={colors.error} />
          <Dialog.Title style={styles.dialogTitle}>
            Excluir Aluno?
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.dialogText}>
              Deseja realmente remover{" "}
              <Text style={styles.boldText}>{aluno.nome}</Text>? Esta ação
              excluirá o cadastro e seus vínculos no servidor.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setConfirmDeleteVisible(false)}
              textColor={colors.textSecondary}
            >
              Cancelar
            </Button>
            <Button
              mode="contained"
              buttonColor={colors.error}
              textColor="#FFFFFF"
              loading={deleteAlunoMutation.isPending}
              disabled={deleteAlunoMutation.isPending}
              onPress={handleConfirmDelete}
            >
              Excluir
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 20,
  },
  loadingText: {
    color: colors.textSecondary,
  },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  modChip: {
    borderRadius: 8,
  },
  modChipText: {
    fontWeight: "800",
    fontSize: 12,
  },
  vencChip: {
    backgroundColor: colors.surfaceVariant,
    borderRadius: 8,
  },
  vencChipText: {
    fontWeight: "700",
    color: colors.secondary,
  },
  alunoNome: {
    fontWeight: "800",
    color: colors.secondary,
  },
  escolaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  escolaText: {
    color: colors.textSecondary,
    fontWeight: "600",
  },
  actionsGrid: {
    gap: 10,
    marginTop: 6,
  },
  primaryBtn: {
    borderRadius: 12,
  },
  primaryBtnContent: {
    height: 52,
  },
  primaryBtnLabel: {
    fontWeight: "800",
    fontSize: 16,
  },
  editBtn: {
    borderRadius: 12,
    borderColor: colors.border,
  },
  secondaryBtnContent: {
    minHeight: 48,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontWeight: "800",
    color: colors.secondary,
  },
  divider: {
    marginVertical: 12,
  },
  respInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  respName: {
    fontWeight: "800",
    color: colors.secondary,
  },
  respMeta: {
    color: colors.textSecondary,
    marginTop: 2,
  },
  contactButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  contactBtn: {
    flex: 1,
    borderRadius: 12,
  },
  addressBlock: {
    gap: 12,
  },
  addressItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  addressLabel: {
    color: colors.textSecondary,
    fontWeight: "700",
  },
  addressValue: {
    color: colors.text,
    fontWeight: "600",
    marginTop: 2,
  },
  rotasStatusList: {
    gap: 10,
  },
  rotaStatusItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.background,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rotaStatusName: {
    color: colors.secondary,
    fontWeight: "700",
    marginTop: 2,
  },
  emptyMensalidadesText: {
    color: colors.textSecondary,
    textAlign: "center",
    paddingVertical: 12,
  },
  faturaItem: {
    paddingVertical: 10,
    gap: 8,
  },
  faturaBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  faturaTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  faturaValor: {
    fontWeight: "800",
    color: colors.secondary,
  },
  faturaVenc: {
    color: colors.textSecondary,
  },
  pagoEmText: {
    color: "#166534",
    fontWeight: "700",
    marginTop: 2,
  },
  faturaActions: {
    gap: 8,
    marginTop: 4,
  },
  faturaActionBtn: {
    width: "100%",
    borderRadius: 10,
  },
  undoPayBtn: {
    width: "100%",
    borderRadius: 10,
    borderColor: "#FDBA74",
    backgroundColor: "#FFF7ED",
  },
  deleteBtn: {
    borderRadius: 12,
    borderColor: "#FCA5A5",
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 18,
  },
  dialogTitle: {
    textAlign: "center",
    fontWeight: "800",
    color: colors.secondary,
  },
  dialogText: {
    color: colors.text,
    textAlign: "center",
    lineHeight: 20,
  },
  boldText: {
    fontWeight: "700",
    color: colors.secondary,
  },
});
