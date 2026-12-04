import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  FAB,
  IconButton,
  Portal,
  ProgressBar,
  SegmentedButtons,
  Surface,
  Text,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors } from "../../../theme";
import {
  MODALIDADES,
  alunoVinculadoNaRota,
  formatarDiasRegraAgenda,
  formatarDiasRotaCurto,
  modalidadeEfetivaDoAluno,
} from "../../../constants";
import { useAuthStore } from "../../../store/useAuthStore";
import { useAppStore } from "../../../store/useAppStore";
import { useRotasQuery } from "../../../hooks/useRotas";
import {
  useAlunosDaRotaQuery,
  useAlunosQuery,
  useDesvincularAlunoRotaMutation,
  useVincularAlunoRotaMutation,
} from "../../../hooks/useAlunos";
import EmptyState from "../../../components/EmptyState";
import LotacaoConflitoDialog from "../../../components/alunos/LotacaoConflitoDialog";

/**
 * Tela de Lotação da Rota — separando Turno Escolar (Manhã | Tarde) de Sentido (Ida | Volta).
 * Permite visualizar e gerenciar passageiros da Ida e da Volta em cada rota escolar.
 */
export default function LotacaoRotaScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const rotaAtiva = useAppStore((state) => state.rotaAtiva);
  const setRotaAtiva = useAppStore((state) => state.setRotaAtiva);

  const isMotorista = user?.tipo === "MOTORISTA" || !user?.tipo;

  const [sentidoaba, setSentidoAba] = useState("IDA");
  const ehVolta = sentidoaba === "VOLTA";

  const rotasQuery = useRotasQuery({ enabled: isMotorista });
  const rotas = Array.isArray(rotasQuery.data) ? rotasQuery.data : [];

  const rotaSelecionada = useMemo(() => {
    if (rotas.length === 0) return null;
    return rotas.find((r) => r.id === rotaAtiva?.id) || rotas[0];
  }, [rotas, rotaAtiva?.id]);

  useEffect(() => {
    if (rotaSelecionada && rotaSelecionada.id !== rotaAtiva?.id) {
      setRotaAtiva(rotaSelecionada);
    }
  }, [rotaSelecionada, rotaAtiva?.id, setRotaAtiva]);

  const alunosRotaQuery = useAlunosDaRotaQuery(rotaSelecionada?.id);
  const todosAlunosQuery = useAlunosQuery({ enabled: isMotorista });

  const vincularMutation = useVincularAlunoRotaMutation();
  const desvincularMutation = useDesvincularAlunoRotaMutation();

  const [pickerVisible, setPickerVisible] = useState(false);
  const [alunoParaDesvincular, setAlunoParaDesvincular] = useState(null);
  const [lotacaoConflito, setLotacaoConflito] = useState(null);

  const todosVinculadosRota = useMemo(
    () => (Array.isArray(alunosRotaQuery.data) ? alunosRotaQuery.data : []),
    [alunosRotaQuery.data],
  );

  const alunosDaIda = useMemo(
    () =>
      todosVinculadosRota
        .filter((a) => alunoVinculadoNaRota(a, rotaSelecionada?.id, "IDA").vinculado)
        .sort((a, b) => {
          const oA = alunoVinculadoNaRota(a, rotaSelecionada?.id, "IDA").ordemIda;
          const oB = alunoVinculadoNaRota(b, rotaSelecionada?.id, "IDA").ordemIda;
          return (oA ?? a.ordemNaRotaIda ?? 999) - (oB ?? b.ordemNaRotaIda ?? 999);
        }),
    [todosVinculadosRota, rotaSelecionada?.id],
  );

  const alunosDaVolta = useMemo(
    () =>
      todosVinculadosRota
        .filter((a) => alunoVinculadoNaRota(a, rotaSelecionada?.id, "VOLTA").vinculado)
        .sort((a, b) => {
          const oA = alunoVinculadoNaRota(a, rotaSelecionada?.id, "VOLTA").ordemVolta;
          const oB = alunoVinculadoNaRota(b, rotaSelecionada?.id, "VOLTA").ordemVolta;
          return (oA ?? a.ordemNaRotaVolta ?? 999) - (oB ?? b.ordemNaRotaVolta ?? 999);
        }),
    [todosVinculadosRota, rotaSelecionada?.id],
  );

  const alunosVisiveis = ehVolta ? alunosDaVolta : alunosDaIda;

  const todosAlunos = Array.isArray(todosAlunosQuery.data)
    ? todosAlunosQuery.data
    : [];

  // Qualquer aluno ainda não vinculado neste sentido da rota pode ser adicionado livremente
  const alunosDisponiveis = useMemo(() => {
    if (!rotaSelecionada) return [];
    const idsNoSentido = new Set(alunosVisiveis.map((a) => a.id));
    return todosAlunos.filter((a) => !idsNoSentido.has(a.id));
  }, [todosAlunos, alunosVisiveis, rotaSelecionada]);

  const capacidadeMaxima =
    rotaSelecionada?.motorista?.capacidadeVan ||
    user?.motorista?.capacidadeVan ||
    15;
  const vagasOcupadas = alunosVisiveis.length;
  const percentual = Math.min(
    1,
    capacidadeMaxima > 0 ? vagasOcupadas / capacidadeMaxima : 0,
  );
  const isLotada = vagasOcupadas >= capacidadeMaxima;

  const handleVincularAluno = async (aluno) => {
    if (!rotaSelecionada) return;
    if (isLotada) {
      setPickerVisible(false);
      setLotacaoConflito({
        message: `A van já atingiu a capacidade máxima (${vagasOcupadas}/${capacidadeMaxima} vagas) na ${ehVolta ? "Volta" : "Ida"} desta rota.`,
        rota: rotaSelecionada,
        aluno,
      });
      return;
    }

    // Se o aluno é IDA_E_VOLTA e ainda não está vinculado a esta rota, vincula em AMBOS;
    // se já estiver no outro sentido desta rota, vincula no sentido atual
    const jaEstaNestaRota = alunoVinculadoNaRota(aluno, rotaSelecionada.id);
    const tipoTrajeto =
      aluno.modalidade === "IDA_E_VOLTA" &&
      !jaEstaNestaRota.vinculado &&
      alunosDaIda.length < capacidadeMaxima &&
      alunosDaVolta.length < capacidadeMaxima
        ? "AMBOS"
        : ehVolta
          ? "VOLTA"
          : "IDA";

    try {
      await vincularMutation.mutateAsync({
        rotaId: rotaSelecionada.id,
        alunoId: aluno.id,
        tipoTrajeto,
      });
      setPickerVisible(false);
    } catch (error) {
      setPickerVisible(false);
      if (error?.response?.status === 409) {
        setLotacaoConflito({
          message:
            error.friendlyMessage ||
            "Capacidade máxima da van para esta rota foi atingida.",
          rota: rotaSelecionada,
          aluno,
        });
      }
    }
  };

  const handleConfirmDesvincular = async (sentidoAlvo = "AMBOS") => {
    if (!alunoParaDesvincular || !rotaSelecionada) return;
    try {
      await desvincularMutation.mutateAsync({
        rotaId: rotaSelecionada.id,
        alunoId: alunoParaDesvincular.id,
        sentido: sentidoAlvo,
      });
    } finally {
      setAlunoParaDesvincular(null);
    }
  };

  if (rotasQuery.isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="bodyMedium" style={styles.loadingText}>
          Carregando rotas da van...
        </Text>
      </View>
    );
  }

  if (rotas.length === 0) {
    return (
      <View style={styles.centered}>
        <EmptyState
          icon="map-marker-plus-outline"
          title="Nenhuma rota cadastrada"
          description="Cadastre uma rota na aba Rotas antes de alocar alunos na van."
          actionLabel="Ir para Rotas"
          onAction={() => router.push("/(tabs)/rotas")}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Surface style={styles.selectorPanel} elevation={1}>
        <Text variant="labelSmall" style={styles.selectorLabel}>
          Rota Escolar ({rotaSelecionada?.turno === "TARDE" ? "Turno da Tarde" : "Turno da Manhã"} • {formatarDiasRotaCurto(rotaSelecionada?.diasSemana)})
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rotasRow}
        >
          {rotas.map((r) => {
            const selected = r.id === rotaSelecionada?.id;
            return (
              <Chip
                key={r.id}
                selected={selected}
                icon={r.turno === "TARDE" ? "weather-sunset" : "weather-sunny"}
                onPress={() => setRotaAtiva(r)}
                style={[
                  styles.rotaChip,
                  selected && styles.rotaChipSelected,
                ]}
                textStyle={selected ? styles.rotaChipTextSelected : undefined}
              >
                {r.nome} ({r.turno === "TARDE" ? "Tarde" : "Manhã"})
              </Chip>
            );
          })}
        </ScrollView>

        <SegmentedButtons
          value={sentidoaba}
          onValueChange={setSentidoAba}
          density="small"
          buttons={[
            {
              value: "IDA",
              label: `Ida (${alunosDaIda.length}/${capacidadeMaxima})`,
              icon: "home-export-outline",
            },
            {
              value: "VOLTA",
              label: `Volta (${alunosDaVolta.length}/${capacidadeMaxima})`,
              icon: "home-import-outline",
            },
          ]}
        />

        {rotaSelecionada ? (
          <View
            style={[
              styles.capacityCard,
              isLotada && styles.capacityCardLotada,
            ]}
          >
            <View style={styles.capacityHeader}>
              <View style={styles.capacityTitleRow}>
                <MaterialCommunityIcons
                  name={isLotada ? "bus-alert" : "seat-passenger"}
                  size={20}
                  color={isLotada ? colors.error : colors.secondary}
                />
                <Text variant="titleSmall" style={styles.capacityTitle}>
                  {ehVolta ? "Volta" : "Ida"}: {vagasOcupadas} /{" "}
                  {capacidadeMaxima} passageiros
                </Text>
              </View>
              <Chip
                compact
                style={[
                  styles.statusChip,
                  isLotada ? styles.statusChipFull : styles.statusChipOpen,
                ]}
                textStyle={[
                  styles.statusChipText,
                  { color: isLotada ? "#991B1B" : "#166534" },
                ]}
              >
                {isLotada
                  ? "VAN LOTADA"
                  : `${capacidadeMaxima - vagasOcupadas} vagas livres`}
              </Chip>
            </View>
            <ProgressBar
              progress={percentual}
              color={isLotada ? colors.error : colors.primary}
              style={styles.progressBar}
            />
          </View>
        ) : null}
      </Surface>

      {alunosRotaQuery.isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text variant="bodyMedium" style={styles.loadingText}>
            Buscando passageiros da rota...
          </Text>
        </View>
      ) : (
        <FlatList
          data={alunosVisiveis}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={alunosRotaQuery.isRefetching}
              onRefresh={alunosRotaQuery.refetch}
              colors={[colors.primary]}
            />
          }
          renderItem={({ item, index }) => {
            const vincInfo = alunoVinculadoNaRota(item, rotaSelecionada?.id);
            const ordem = ehVolta
              ? (vincInfo.ordemVolta ?? item.ordemNaRotaVolta)
              : (vincInfo.ordemIda ?? item.ordemNaRotaIda);
            const endereco = ehVolta
              ? (vincInfo.vinculo?.enderecoVolta ||
                item.enderecoDesembarque ||
                item.enderecoEmbarque)
              : (vincInfo.vinculo?.enderecoIda ||
                item.enderecoEmbarque ||
                item.enderecoDesembarque);
            const sentidoNaRota =
              vincInfo.ida && vincInfo.volta
                ? "Ida e Volta"
                : vincInfo.ida
                  ? "Só Ida"
                  : "Só Volta";
            const diasAlunoTexto =
              Array.isArray(vincInfo.diasSemana) && vincInfo.diasSemana.length > 0
                ? ` • ${formatarDiasRegraAgenda(vincInfo.diasSemana)}`
                : "";

            return (
              <Card style={styles.passengerCard} mode="elevated">
                <Card.Content style={styles.passengerRow}>
                  <View style={styles.orderBadge}>
                    <Text variant="labelLarge" style={styles.orderText}>
                      #{ordem || index + 1}
                    </Text>
                  </View>
                  <View style={styles.passengerInfo}>
                    <Text variant="titleSmall" style={styles.passengerName}>
                      {item.nome}
                    </Text>
                    <Text variant="bodySmall" style={styles.passengerMeta}>
                      {item.escola} • {sentidoNaRota}
                      {diasAlunoTexto}
                    </Text>
                    {endereco ? (
                      <Text
                        variant="labelSmall"
                        style={styles.passengerAddress}
                        numberOfLines={1}
                      >
                        {endereco}
                      </Text>
                    ) : null}
                  </View>
                  <IconButton
                    icon="link-off"
                    iconColor={colors.error}
                    size={22}
                    onPress={() => setAlunoParaDesvincular(item)}
                    accessibilityLabel="Desvincular aluno da rota"
                  />
                </Card.Content>
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="seat-outline"
              title={`Sem alunos na ${ehVolta ? "Volta" : "Ida"} desta rota`}
              description="Toque em 'Vincular Aluno' para adicionar passageiros compatíveis a este trajeto."
              actionLabel="Vincular Aluno"
              onAction={() => setPickerVisible(true)}
            />
          }
        />
      )}

      <FAB
        icon="account-plus"
        label="Vincular Aluno"
        style={[styles.fab, isLotada && styles.fabWarning]}
        color={isLotada ? "#FFFFFF" : colors.secondary}
        onPress={() => setPickerVisible(true)}
      />

      <Portal>
        <Dialog
          visible={pickerVisible}
          onDismiss={() => setPickerVisible(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>
            Vincular na {ehVolta ? "Volta" : "Ida"}
          </Dialog.Title>
          <Dialog.Content>
            {todosAlunosQuery.isLoading ? (
              <ActivityIndicator
                size="small"
                color={colors.primary}
                style={{ marginVertical: 16 }}
              />
            ) : alunosDisponiveis.length === 0 ? (
              <Text variant="bodyMedium" style={styles.dialogText}>
                Todos os alunos compatíveis com a {ehVolta ? "Volta" : "Ida"} já
                estão vinculados a esta rota (ou ainda não há alunos cadastrados).
              </Text>
            ) : (
              <ScrollView style={styles.pickerScroll}>
                {alunosDisponiveis.map((aluno, idx) => {
                  const mod =
                    MODALIDADES[modalidadeEfetivaDoAluno(aluno)] ||
                    MODALIDADES.IDA_E_VOLTA;
                  return (
                    <View key={aluno.id}>
                      <View style={styles.pickerItem}>
                        <View style={{ flex: 1 }}>
                          <Text variant="titleSmall" style={styles.passengerName}>
                            {aluno.nome}
                          </Text>
                          <Text variant="labelSmall" style={styles.passengerMeta}>
                            {aluno.escola} • {mod.shortLabel}
                          </Text>
                        </View>
                        <Button
                          mode="contained"
                          compact
                          buttonColor={colors.primary}
                          textColor={colors.text}
                          loading={vincularMutation.isPending}
                          disabled={vincularMutation.isPending || isLotada}
                          onPress={() => handleVincularAluno(aluno)}
                        >
                          {isLotada ? "Lotada" : "Vincular"}
                        </Button>
                      </View>
                      {idx < alunosDisponiveis.length - 1 && <Divider />}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setPickerVisible(false)}
              textColor={colors.textSecondary}
            >
              Fechar
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Portal>
        <Dialog
          visible={Boolean(alunoParaDesvincular)}
          onDismiss={() => setAlunoParaDesvincular(null)}
          style={styles.dialog}
        >
          <Dialog.Icon icon="link-off" color={colors.error} />
          <Dialog.Title style={styles.dialogTitle}>
            Desvincular {alunoParaDesvincular?.nome}?
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.dialogText}>
              Deseja desvincular apenas da{" "}
              <Text style={styles.boldText}>{ehVolta ? "Volta" : "Ida"}</Text>{" "}
              ou da rota inteira (Ida e Volta)?
            </Text>
          </Dialog.Content>
          <Dialog.Actions style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button
              onPress={() => setAlunoParaDesvincular(null)}
              disabled={desvincularMutation.isPending}
              textColor={colors.textSecondary}
            >
              Cancelar
            </Button>
            {(() => {
              const infoDesc = alunoVinculadoNaRota(
                alunoParaDesvincular,
                rotaSelecionada?.id,
              );
              return infoDesc.ida && infoDesc.volta ? (
                <Button
                  mode="outlined"
                  textColor={colors.error}
                  disabled={desvincularMutation.isPending}
                  onPress={() =>
                    handleConfirmDesvincular(ehVolta ? "VOLTA" : "IDA")
                  }
                >
                  Só da {ehVolta ? "Volta" : "Ida"}
                </Button>
              ) : null;
            })()}
            <Button
              mode="contained"
              buttonColor={colors.error}
              textColor="#FFFFFF"
              loading={desvincularMutation.isPending}
              disabled={desvincularMutation.isPending}
              onPress={() => handleConfirmDesvincular("AMBOS")}
            >
              Desvincular
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <LotacaoConflitoDialog
        conflito={lotacaoConflito}
        onDismiss={() => setLotacaoConflito(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  loadingText: {
    color: colors.textSecondary,
  },
  selectorPanel: {
    backgroundColor: colors.surface,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  selectorLabel: {
    color: colors.textSecondary,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  rotasRow: {
    gap: 8,
  },
  rotaChip: {
    backgroundColor: colors.surfaceVariant,
  },
  rotaChipSelected: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryDark,
  },
  rotaChipTextSelected: {
    fontWeight: "700",
    color: colors.secondary,
  },
  capacityCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  capacityCardLotada: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  capacityHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  capacityTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  capacityTitle: {
    fontWeight: "800",
    color: colors.secondary,
  },
  statusChip: {
    borderRadius: 8,
  },
  statusChipOpen: {
    backgroundColor: "#DCFCE7",
  },
  statusChipFull: {
    backgroundColor: "#FEE2E2",
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: "800",
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E2E8F0",
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
  },
  passengerCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  passengerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  orderBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  orderText: {
    fontWeight: "800",
    color: "#92400E",
  },
  passengerInfo: {
    flex: 1,
  },
  passengerName: {
    fontWeight: "700",
    color: colors.secondary,
  },
  passengerMeta: {
    color: colors.textSecondary,
  },
  passengerAddress: {
    color: colors.info,
    marginTop: 2,
  },
  fab: {
    position: "absolute",
    right: 18,
    bottom: 20,
    backgroundColor: colors.primary,
    borderRadius: 16,
  },
  fabWarning: {
    backgroundColor: colors.error,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 18,
  },
  dialogTitle: {
    fontWeight: "800",
    color: colors.secondary,
  },
  dialogText: {
    color: colors.text,
    lineHeight: 20,
  },
  boldText: {
    fontWeight: "700",
    color: colors.secondary,
  },
  pickerScroll: {
    maxHeight: 280,
  },
  pickerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
});
