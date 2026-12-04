import React from "react";
import { View, StyleSheet } from "react-native";
import {
  Card,
  Text,
  Chip,
  Button,
  Divider,
} from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../../theme";
import {
  MODALIDADES,
  extrairVinculosEfetivos,
  formatarDiasRegraAgenda,
  formatarDiasRotaCurto,
  modalidadeEfetivaDoAluno,
} from "../../constants";

/**
 * Card de Aluno — Fase 4
 * Destaca claramente todas as rotas vinculadas (ou badge "Sem rota"), escola, responsável
 * e no máximo 2 ações diretas no rodapé (toque no card abre Detalhe do Aluno).
 */
export default function AlunoCard({
  aluno,
  rotas = [],
  onPress,
  onVincularRota,
  onWhatsApp,
}) {
  const mod =
    MODALIDADES[modalidadeEfetivaDoAluno(aluno)] || MODALIDADES.IDA_E_VOLTA;
  const vinculos = extrairVinculosEfetivos(aluno);
  const semRota = vinculos.length === 0;
  const responsavelNome = aluno.responsavel?.usuario?.nome;

  return (
    <Card
      style={styles.card}
      mode="elevated"
      onPress={() => onPress && onPress(aluno)}
    >
      <Card.Content>
        {/* Cabeçalho: Modalidade + Badge Sem Rota quando aplicável */}
        <View style={styles.headerRow}>
          <View style={styles.badgesLeft}>
            <Chip
              icon={mod.icon}
              compact
              style={[styles.modChip, { backgroundColor: mod.bg }]}
              textStyle={[styles.modChipText, { color: mod.text }]}
            >
              {mod.shortLabel}
            </Chip>

            {semRota ? (
              <Chip
                icon="alert-circle-outline"
                compact
                style={styles.semRotaChip}
                textStyle={styles.semRotaChipText}
              >
                Sem rota
              </Chip>
            ) : null}
          </View>

          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={colors.textSecondary}
          />
        </View>

        {/* Nome do Aluno e Escola */}
        <View style={styles.titleRow}>
          <MaterialCommunityIcons
            name="account-school"
            size={24}
            color={colors.primaryDark}
            style={styles.studentIcon}
          />
          <View style={{ flex: 1 }}>
            <Text
              variant="titleMedium"
              style={styles.alunoNome}
              numberOfLines={2}
            >
              {aluno.nome}
            </Text>
            <View style={styles.escolaRow}>
              <MaterialCommunityIcons
                name="school-outline"
                size={15}
                color={colors.textSecondary}
              />
              <Text
                variant="bodySmall"
                style={styles.escolaText}
                numberOfLines={1}
              >
                {aluno.escola}
              </Text>
              {aluno.diaVencimentoMensalidade ? (
                <Text variant="labelSmall" style={styles.vencimentoTag}>
                  • Venc. dia {aluno.diaVencimentoMensalidade}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* Responsável */}
        {responsavelNome ? (
          <View style={styles.metaRow}>
            <MaterialCommunityIcons
              name="account-tie-outline"
              size={15}
              color={colors.textSecondary}
            />
            <Text
              variant="bodySmall"
              style={styles.metaText}
              numberOfLines={1}
            >
              Responsável: {responsavelNome}
            </Text>
          </View>
        ) : null}

        {/* Status das Rotas Vinculadas (suporta múltiplas rotas por aluno) */}
        <View style={styles.rotasRow}>
          {vinculos.length === 0 ? (
            <View style={[styles.rotaPill, styles.rotaPillEmpty]}>
              <MaterialCommunityIcons
                name="bus-alert"
                size={14}
                color={colors.textSecondary}
              />
              <Text
                variant="labelSmall"
                style={styles.rotaPillText}
                numberOfLines={1}
              >
                Nenhuma rota vinculada
              </Text>
            </View>
          ) : (
            vinculos.map((v) => {
              const rotaObj =
                rotas.find((r) => String(r.id) === String(v.rotaId)) ||
                (String(aluno.rotaIda?.id) === String(v.rotaId)
                  ? aluno.rotaIda
                  : null) ||
                (String(aluno.rotaVolta?.id) === String(v.rotaId)
                  ? aluno.rotaVolta
                  : null);
              const isTarde = rotaObj?.turno === "TARDE";
              const sentidoTexto =
                v.ida && v.volta
                  ? "Ida e Volta"
                  : v.ida
                    ? "Só Ida"
                    : "Só Volta";
              const temEndCustom = Boolean(v.enderecoIda || v.enderecoVolta);
              const diasTexto =
                Array.isArray(v.diasSemana) && v.diasSemana.length > 0
                  ? formatarDiasRegraAgenda(v.diasSemana)
                  : formatarDiasRotaCurto(rotaObj?.diasSemana);
              return (
                <View
                  key={v.rotaId}
                  style={[
                    styles.rotaPill,
                    isTarde ? styles.rotaPillVolta : styles.rotaPillActive,
                  ]}
                >
                  <MaterialCommunityIcons
                    name={isTarde ? "weather-sunset" : "weather-sunny"}
                    size={14}
                    color={isTarde ? "#1E40AF" : "#92400E"}
                  />
                  <Text
                    variant="labelSmall"
                    style={[
                      styles.rotaPillText,
                      { color: isTarde ? "#1E40AF" : "#92400E" },
                    ]}
                    numberOfLines={1}
                  >
                    {rotaObj?.turno === "TARDE" ? "Tarde" : "Manhã"}:{" "}
                    {rotaObj?.nome || "Rota"} ({sentidoTexto} • {diasTexto})
                    {temEndCustom ? " • 📍" : ""}
                  </Text>
                </View>
              );
            })
          )}

          {Array.isArray(aluno.agendaEnderecos) &&
          aluno.agendaEnderecos.length > 0 ? (
            <View style={[styles.rotaPill, { backgroundColor: "#F3E8FF" }]}>
              <MaterialCommunityIcons
                name="calendar-clock"
                size={14}
                color="#6B21A8"
              />
              <Text
                variant="labelSmall"
                style={[styles.rotaPillText, { color: "#6B21A8" }]}
                numberOfLines={1}
              >
                {aluno.agendaEnderecos.length}{" "}
                {aluno.agendaEnderecos.length === 1
                  ? "exceção semanal de endereço"
                  : "exceções semanais de endereço"}
              </Text>
            </View>
          ) : null}
        </View>

        <Divider style={styles.divider} />

        {/* Rodapé com até 2 ações rápidas (3ª ação é o toque no card para Detalhe) */}
        <View style={styles.footerRow}>
          {onWhatsApp ? (
            <Button
              mode="outlined"
              icon="whatsapp"
              textColor="#166534"
              style={styles.whatsappBtn}
              contentStyle={styles.footerBtnContent}
              onPress={() => onWhatsApp(aluno)}
            >
              WhatsApp
            </Button>
          ) : null}

          {onVincularRota ? (
            <Button
              mode={semRota ? "contained" : "contained-tonal"}
              icon="bus-stop"
              buttonColor={semRota ? colors.primary : colors.primaryLight}
              textColor={colors.text}
              style={styles.footerBtn}
              contentStyle={styles.footerBtnContent}
              labelStyle={styles.primaryBtnLabel}
              onPress={() => onVincularRota(aluno)}
            >
              {semRota ? "Vincular rota" : "Alterar rota"}
            </Button>
          ) : null}
        </View>
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 14,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 6,
  },
  badgesLeft: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    flex: 1,
  },
  modChip: {
    borderRadius: 8,
  },
  modChipText: {
    fontWeight: "700",
    fontSize: 11,
  },
  semRotaChip: {
    borderRadius: 8,
    backgroundColor: "#FFEDD5",
  },
  semRotaChipText: {
    fontWeight: "800",
    fontSize: 11,
    color: "#9A3412",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  studentIcon: {
    marginRight: 10,
  },
  alunoNome: {
    fontWeight: "800",
    color: colors.secondary,
  },
  escolaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
    flexWrap: "wrap",
  },
  escolaText: {
    color: colors.textSecondary,
    fontWeight: "600",
    flexShrink: 1,
  },
  vencimentoTag: {
    color: colors.primaryDark,
    fontWeight: "700",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  metaText: {
    color: colors.textSecondary,
    flex: 1,
  },
  rotasRow: {
    gap: 6,
  },
  rotaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rotaPillActive: {
    backgroundColor: "#FEF3C7",
  },
  rotaPillVolta: {
    backgroundColor: "#DBEAFE",
  },
  rotaPillEmpty: {
    backgroundColor: colors.surfaceVariant,
  },
  rotaPillText: {
    color: colors.textSecondary,
    fontWeight: "700",
    flex: 1,
  },
  divider: {
    marginVertical: 12,
  },
  footerRow: {
    flexDirection: "row",
    gap: 10,
  },
  whatsappBtn: {
    flex: 1,
    borderRadius: 10,
    borderColor: "#86EFAC",
  },
  footerBtn: {
    flex: 1,
    borderRadius: 10,
  },
  footerBtnContent: {
    minHeight: 48,
  },
  primaryBtnLabel: {
    fontWeight: "800",
  },
});
