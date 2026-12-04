import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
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
  HelperText,
  IconButton,
  Portal,
  ProgressBar,
  SegmentedButtons,
  Surface,
  Switch,
  Text,
  TextInput,
} from "react-native-paper";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { colors } from "../../../theme";
import {
  DIAS_SEMANA,
  MODALIDADES,
  formatarDiasRegraAgenda,
  formatarSentidoRegra,
  formatarTurnoRegra,
} from "../../../constants";
import { mascaraTelefone } from "../../../utils/format";
import {
  validarDiaVencimento,
  validarEmail,
  validarTelefone,
} from "../../../utils/validators";
import { signUpRequest } from "../../../api/authApi";
import { useAppStore } from "../../../store/useAppStore";
import {
  ALUNOS_KEYS,
  registrarResponsavelDoMotoristaLocal,
  useAlunoDetailQuery,
  useCreateAlunoMutation,
  useResponsaveisQuery,
  useUpdateAlunoMutation,
} from "../../../hooks/useAlunos";
import { useAuthStore } from "../../../store/useAuthStore";
import { BAIRROS_RECIFE, geocodificarEndereco } from "../../../utils/geocoding";

const APELIDOS_RAPIDOS = ["Casa do Pai", "Casa da Mãe", "Casa da Avó", "Reforço / Curso"];

/**
 * Formulário de Aluno em 4 Etapas — com suporte completo a:
 * - Modalidades (`IDA_E_VOLTA`, `APENAS_IDA`, `APENAS_VOLTA`)
 * - Endereços padrão independentes para Ida e Volta
 * - Agenda semanal de endereços por dia da semana e sentido (ex.: Seg Ida Pai, Qui Volta Mãe, resto Avó)
 */
export default function AlunoFormScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams();
  const queryClient = useQueryClient();
  const showSnackbar = useAppStore((state) => state.showSnackbar);
  const userId = useAuthStore((state) => state.user?.id);

  const alunoId = params.id
    ? Array.isArray(params.id)
      ? params.id[0]
      : String(params.id)
    : null;
  const isEditMode = Boolean(alunoId);

  const [etapa, setEtapa] = useState(1);

  const { data: alunoDetalhe, isLoading: loadingDetalhe } =
    useAlunoDetailQuery(alunoId);
  const { data: responsaveis = [], isLoading: loadingResponsaveis } =
    useResponsaveisQuery();

  const createMutation = useCreateAlunoMutation();
  const updateMutation = useUpdateAlunoMutation();
  const [geocodificando, setGeocodificando] = useState(false);
  const isSubmitting =
    geocodificando || createMutation.isPending || updateMutation.isPending;

  const [nome, setNome] = useState("");
  const [escola, setEscola] = useState("");
  const [responsavelId, setResponsavelId] = useState("");
  const [modalidade, setModalidade] = useState("IDA_E_VOLTA");
  const [mesmoEndereco, setMesmoEndereco] = useState(true);

  const [enderecoEmbarque, setEnderecoEmbarque] = useState("");
  const [latitudeEmbarque, setLatitudeEmbarque] = useState("");
  const [longitudeEmbarque, setLongitudeEmbarque] = useState("");

  const [enderecoDesembarque, setEnderecoDesembarque] = useState("");
  const [latitudeDesembarque, setLatitudeDesembarque] = useState("");
  const [longitudeDesembarque, setLongitudeDesembarque] = useState("");

  const [agendaEnderecos, setAgendaEnderecos] = useState([]);

  const [nomeContatoEntrega, setNomeContatoEntrega] = useState("");
  const [telefoneContatoEntrega, setTelefoneContatoEntrega] = useState("");
  const [diaVencimento, setDiaVencimento] = useState("10");

  const [formError, setFormError] = useState("");

  // Modal: Cadastrar Novo Responsável
  const [novoRespModalVisible, setNovoRespModalVisible] = useState(false);
  const [novoRespNome, setNovoRespNome] = useState("");
  const [novoRespTelefone, setNovoRespTelefone] = useState("");
  const [novoRespEmail, setNovoRespEmail] = useState("");
  const [novoRespErro, setNovoRespErro] = useState("");
  const [criandoResp, setCriandoResp] = useState(false);

  // Modal: Adicionar / Editar Regra de Endereço por Dia da Semana
  const [regraModalVisible, setRegraModalVisible] = useState(false);
  const [regraEditId, setRegraEditId] = useState(null);
  const [regraDias, setRegraDias] = useState([1]);
  const [regraTurno, setRegraTurno] = useState("TODOS");
  const [regraSentido, setRegraSentido] = useState("IDA");
  const [regraApelido, setRegraApelido] = useState("");
  const [regraEndereco, setRegraEndereco] = useState("");
  const [regraLat, setRegraLat] = useState(null);
  const [regraLng, setRegraLng] = useState(null);
  const [regraErro, setRegraErro] = useState("");

  useEffect(() => {
    navigation.setOptions({
      title: isEditMode ? "Editar Aluno" : "Novo Aluno",
    });
  }, [isEditMode, navigation]);

  useEffect(() => {
    if (!alunoDetalhe) return;

    setNome(alunoDetalhe.nome || "");
    setEscola(alunoDetalhe.escola || "");
    setResponsavelId(alunoDetalhe.responsavelId || "");
    setModalidade(alunoDetalhe.modalidade || "IDA_E_VOLTA");

    const emb = alunoDetalhe.enderecoEmbarque || "";
    const des = alunoDetalhe.enderecoDesembarque || "";
    setEnderecoEmbarque(emb);
    setEnderecoDesembarque(des);
    setMesmoEndereco(!des || emb === des);

    setLatitudeEmbarque(
      alunoDetalhe.latitudeEmbarque != null
        ? String(alunoDetalhe.latitudeEmbarque)
        : "",
    );
    setLongitudeEmbarque(
      alunoDetalhe.longitudeEmbarque != null
        ? String(alunoDetalhe.longitudeEmbarque)
        : "",
    );
    setLatitudeDesembarque(
      alunoDetalhe.latitudeDesembarque != null
        ? String(alunoDetalhe.latitudeDesembarque)
        : "",
    );
    setLongitudeDesembarque(
      alunoDetalhe.longitudeDesembarque != null
        ? String(alunoDetalhe.longitudeDesembarque)
        : "",
    );

    setAgendaEnderecos(
      Array.isArray(alunoDetalhe.agendaEnderecos)
        ? alunoDetalhe.agendaEnderecos
        : [],
    );

    setNomeContatoEntrega(alunoDetalhe.nomeContatoEntrega || "");
    setTelefoneContatoEntrega(
      alunoDetalhe.telefoneContatoEntrega
        ? mascaraTelefone(alunoDetalhe.telefoneContatoEntrega)
        : "",
    );
    setDiaVencimento(
      alunoDetalhe.diaVencimentoMensalidade != null
        ? String(alunoDetalhe.diaVencimentoMensalidade)
        : "10",
    );
  }, [alunoDetalhe]);

  const parseOptionalFloat = (val) => {
    if (val === "" || val === null || val === undefined) return null;
    const parsed = Number.parseFloat(String(val).replace(",", ".").trim());
    return Number.isNaN(parsed) ? NaN : parsed;
  };

  const handleToggleMesmoEndereco = (value) => {
    setMesmoEndereco(value);
    if (value) {
      setEnderecoDesembarque(enderecoEmbarque);
      setLatitudeDesembarque(latitudeEmbarque);
      setLongitudeDesembarque(longitudeEmbarque);
    }
  };

  const abrirModalNovaRegra = () => {
    setRegraEditId(null);
    setRegraDias([1]);
    setRegraTurno("TODOS");
    setRegraSentido(
      modalidade === "APENAS_VOLTA"
        ? "VOLTA"
        : modalidade === "APENAS_IDA"
          ? "IDA"
          : "IDA",
    );
    setRegraApelido("");
    setRegraEndereco("");
    setRegraLat(null);
    setRegraLng(null);
    setRegraErro("");
    setRegraModalVisible(true);
  };

  const abrirModalEditarRegra = (regra) => {
    setRegraEditId(regra.id);
    setRegraDias(Array.isArray(regra.diasSemana) ? regra.diasSemana : [1]);
    setRegraTurno(regra.turno || "TODOS");
    setRegraSentido(regra.sentido || "AMBOS");
    setRegraApelido(regra.apelido || "");
    setRegraEndereco(regra.endereco || "");
    setRegraLat(regra.latitude ?? null);
    setRegraLng(regra.longitude ?? null);
    setRegraErro("");
    setRegraModalVisible(true);
  };

  const toggleDiaRegra = (diaNum) => {
    setRegraDias((prev) =>
      prev.includes(diaNum)
        ? prev.filter((d) => d !== diaNum)
        : [...prev, diaNum],
    );
  };

  const handleSalvarRegraLocal = () => {
    setRegraErro("");
    if (regraDias.length === 0) {
      setRegraErro("Selecione pelo menos um dia da semana.");
      return;
    }
    if (!regraEndereco.trim()) {
      setRegraErro("Informe o endereço ou bairro para esse dia.");
      return;
    }

    const sentidoFinal = regraSentido || "AMBOS";

    const item = {
      id: regraEditId || `regra-${Date.now()}`,
      diasSemana: [...regraDias].sort((a, b) => a - b),
      turno: regraTurno || "TODOS",
      sentido: sentidoFinal,
      apelido: regraApelido.trim() || null,
      endereco: regraEndereco.trim(),
      latitude: regraLat,
      longitude: regraLng,
    };

    setAgendaEnderecos((prev) => {
      const idx = prev.findIndex((r) => r.id === item.id);
      if (idx >= 0) {
        const copia = [...prev];
        // Se mudou o texto do endereço, força re-geocodificar no submit
        if (copia[idx].endereco !== item.endereco && regraLat === copia[idx].latitude) {
          item.latitude = null;
          item.longitude = null;
        }
        copia[idx] = item;
        return copia;
      }
      return [...prev, item];
    });
    setRegraModalVisible(false);
  };

  const handleRemoverRegra = (id) => {
    setAgendaEnderecos((prev) => prev.filter((r) => r.id !== id));
  };

  const handleCriarNovoResponsavel = async () => {
    setNovoRespErro("");
    if (!novoRespNome.trim() || novoRespNome.trim().length < 2) {
      setNovoRespErro("Informe o nome do responsável.");
      return;
    }
    const erroTel = validarTelefone(novoRespTelefone);
    if (erroTel) {
      setNovoRespErro(erroTel);
      return;
    }
    const emailFinal =
      novoRespEmail.trim().toLowerCase() ||
      `resp.${Date.now()}@fillmore.app`;
    if (novoRespEmail.trim()) {
      const erroMail = validarEmail(emailFinal);
      if (erroMail) {
        setNovoRespErro(erroMail);
        return;
      }
    }

    setCriandoResp(true);
    try {
      const criado = await signUpRequest({
        nome: novoRespNome.trim(),
        username: novoRespNome.trim(),
        email: emailFinal,
        telefone: novoRespTelefone.trim(),
        senha: `Resp@${String(Date.now()).slice(-6)}`,
        tipo: "RESPONSAVEL",
      });

      const novoId = criado?.responsavel?.id || criado?.user?.responsavel?.id;
      if (novoId) {
        if (userId) {
          await registrarResponsavelDoMotoristaLocal(userId, novoId);
        }
        setResponsavelId(novoId);
      }
      await queryClient.invalidateQueries({
        queryKey: ALUNOS_KEYS.responsaveis,
      });
      if (!nomeContatoEntrega.trim()) {
        setNomeContatoEntrega(novoRespNome.trim());
      }
      if (!telefoneContatoEntrega.trim()) {
        setTelefoneContatoEntrega(mascaraTelefone(novoRespTelefone));
      }

      setNovoRespModalVisible(false);
      setNovoRespNome("");
      setNovoRespTelefone("");
      setNovoRespEmail("");
      showSnackbar("Responsável cadastrado e selecionado!", "success");
    } catch (err) {
      setNovoRespErro(
        err?.friendlyMessage ||
          "Não foi possível cadastrar o responsável. Verifique se o e-mail já existe.",
      );
    } finally {
      setCriandoResp(false);
    }
  };

  const handleNextStep1 = () => {
    setFormError("");
    if (!nome.trim() || nome.trim().length < 2) {
      setFormError("Informe o nome completo do aluno.");
      return;
    }
    if (!escola.trim() || escola.trim().length < 2) {
      setFormError("Informe o nome da escola do aluno.");
      return;
    }
    setEtapa(2);
  };

  const handleNextStep2 = () => {
    setFormError("");
    if (!responsavelId.trim()) {
      setFormError(
        "Selecione um responsável da lista ou toque em 'Cadastrar novo responsável'.",
      );
      return;
    }
    setEtapa(3);
  };

  const handleNextStep3 = () => {
    setFormError("");
    if (modalidade === "APENAS_IDA" && !enderecoEmbarque.trim()) {
      setFormError("Informe o endereço padrão de ida (busca) do aluno.");
      return;
    }
    if (modalidade === "APENAS_VOLTA" && !enderecoDesembarque.trim()) {
      setFormError("Informe o endereço padrão de volta (entrega) do aluno.");
      return;
    }
    if (modalidade === "IDA_E_VOLTA") {
      if (!enderecoEmbarque.trim()) {
        setFormError("Informe o endereço padrão de ida (busca) do aluno.");
        return;
      }
      if (!mesmoEndereco && !enderecoDesembarque.trim()) {
        setFormError(
          "Informe o endereço padrão de volta (entrega) ou ative 'Mesmo endereço na ida e na volta'.",
        );
        return;
      }
    }

    if (telefoneContatoEntrega.trim()) {
      const erroTel = validarTelefone(telefoneContatoEntrega);
      if (erroTel) {
        setFormError(erroTel);
        return;
      }
    }
    setEtapa(4);
  };

  const handleSubmit = async () => {
    setFormError("");

    const erroDia = validarDiaVencimento(diaVencimento, { obrigatorio: true });
    if (erroDia) {
      setFormError(erroDia);
      return;
    }

    const diaVencParsed = Number.parseInt(diaVencimento.trim(), 10);

    const endEmbFinal = enderecoEmbarque.trim() || null;
    const endDesFinal =
      mesmoEndereco && modalidade === "IDA_E_VOLTA"
        ? endEmbFinal
        : enderecoDesembarque.trim() || null;

    let latEmb = endEmbFinal ? parseOptionalFloat(latitudeEmbarque) : null;
    let lngEmb = endEmbFinal ? parseOptionalFloat(longitudeEmbarque) : null;
    let latDes = endDesFinal
      ? parseOptionalFloat(
          mesmoEndereco && modalidade === "IDA_E_VOLTA"
            ? latitudeEmbarque
            : latitudeDesembarque,
        )
      : null;
    let lngDes = endDesFinal
      ? parseOptionalFloat(
          mesmoEndereco && modalidade === "IDA_E_VOLTA"
            ? longitudeEmbarque
            : longitudeDesembarque,
        )
      : null;

    const embMudou =
      !isEditMode || endEmbFinal !== (alunoDetalhe?.enderecoEmbarque || null);
    const desMudou =
      !isEditMode ||
      endDesFinal !== (alunoDetalhe?.enderecoDesembarque || null);

    let agendaGeocodificada = [...agendaEnderecos];

    setGeocodificando(true);
    try {
      if (endEmbFinal && (embMudou || latEmb === null || lngEmb === null)) {
        const geoEmb = await geocodificarEndereco(endEmbFinal);
        latEmb = geoEmb?.latitude ?? null;
        lngEmb = geoEmb?.longitude ?? null;
      }

      if (mesmoEndereco && modalidade === "IDA_E_VOLTA") {
        latDes = latEmb;
        lngDes = lngEmb;
      } else if (
        endDesFinal &&
        (desMudou || latDes === null || lngDes === null)
      ) {
        const geoDes = await geocodificarEndereco(endDesFinal);
        latDes = geoDes?.latitude ?? null;
        lngDes = geoDes?.longitude ?? null;
      }

      // Geocodifica automaticamente qualquer regra da agenda semanal sem coordenadas
      agendaGeocodificada = await Promise.all(
        agendaEnderecos.map(async (regra) => {
          const sentidoCompativel = regra.sentido || "AMBOS";

          if (regra.latitude != null && regra.longitude != null) {
            return { ...regra, sentido: sentidoCompativel };
          }
          const geo = await geocodificarEndereco(regra.endereco);
          return {
            ...regra,
            sentido: sentidoCompativel,
            latitude: geo?.latitude ?? null,
            longitude: geo?.longitude ?? null,
          };
        }),
      );
    } finally {
      setGeocodificando(false);
    }

    const payload = {
      nome: nome.trim(),
      escola: escola.trim(),
      responsavelId: responsavelId.trim(),
      modalidade,
      enderecoEmbarque: endEmbFinal,
      latitudeEmbarque: Number.isNaN(latEmb) ? null : latEmb,
      longitudeEmbarque: Number.isNaN(lngEmb) ? null : lngEmb,
      enderecoDesembarque: endDesFinal,
      latitudeDesembarque: Number.isNaN(latDes) ? null : latDes,
      longitudeDesembarque: Number.isNaN(lngDes) ? null : lngDes,
      agendaEnderecos: agendaGeocodificada,
      nomeContatoEntrega: nomeContatoEntrega.trim() || null,
      telefoneContatoEntrega: telefoneContatoEntrega.trim() || null,
      diaVencimentoMensalidade: diaVencParsed,
    };

    try {
      if (isEditMode) {
        await updateMutation.mutateAsync({ id: alunoId, data: payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      router.back();
    } catch (error) {
      setFormError(
        error.friendlyMessage || "Ocorreu um erro ao salvar os dados do aluno.",
      );
    }
  };

  if (loadingDetalhe) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text variant="bodyMedium" style={styles.loadingText}>
          Carregando dados do aluno...
        </Text>
      </View>
    );
  }

  const responsavelSelecionado = responsaveis.find(
    (r) => r.responsavel?.id === responsavelId,
  );
  const modInfo = MODALIDADES[modalidade] || MODALIDADES.IDA_E_VOLTA;

  return (
    <KeyboardAvoidingView
      style={styles.keyboardView}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Cabeçalho de Progresso */}
        <Surface style={styles.stepHeaderCard} elevation={1}>
          <View style={styles.stepHeaderTop}>
            <Text variant="labelLarge" style={styles.stepTag}>
              ETAPA {etapa} DE 4
            </Text>
            <Text variant="bodySmall" style={styles.stepSubtitle}>
              {etapa === 1
                ? "Aluno e Escola"
                : etapa === 2
                  ? "Responsável e Modalidade"
                  : etapa === 3
                    ? "Endereços e Rotina Semanal"
                    : "Vencimento e Revisão"}
            </Text>
          </View>
          <ProgressBar
            progress={etapa / 4}
            color={colors.primary}
            style={styles.progressBar}
          />
        </Surface>

        <Surface style={styles.formCard} elevation={1}>
          {etapa === 1 ? (
            <>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                1. Aluno e Escola
              </Text>
              <Text variant="bodySmall" style={styles.helperCopy}>
                Informe o nome completo da criança e o colégio onde estuda.
              </Text>

              <TextInput
                label="Nome Completo do Aluno *"
                placeholder="Ex.: Lucas Ferreira"
                mode="outlined"
                value={nome}
                onChangeText={(v) => {
                  setNome(v);
                  if (formError) setFormError("");
                }}
                left={<TextInput.Icon icon="account-school" />}
                style={styles.input}
              />

              <TextInput
                label="Escola *"
                placeholder="Ex.: Colégio Santa Maria / Damas"
                mode="outlined"
                value={escola}
                onChangeText={(v) => {
                  setEscola(v);
                  if (formError) setFormError("");
                }}
                left={<TextInput.Icon icon="school-outline" />}
                style={styles.input}
              />

              {formError ? (
                <HelperText type="error" visible style={styles.errorText}>
                  {formError}
                </HelperText>
              ) : null}

              <View style={styles.actionsRow}>
                <Button
                  mode="outlined"
                  onPress={() => router.back()}
                  style={styles.backBtn}
                  contentStyle={styles.secondaryBtnContent}
                  textColor={colors.secondary}
                >
                  Cancelar
                </Button>
                <Button
                  mode="contained"
                  icon="arrow-right"
                  contentStyle={[
                    styles.primaryBtnContent,
                    { flexDirection: "row-reverse" },
                  ]}
                  style={styles.primaryBtn}
                  buttonColor={colors.primary}
                  textColor={colors.text}
                  labelStyle={styles.primaryBtnLabel}
                  onPress={handleNextStep1}
                >
                  Continuar
                </Button>
              </View>
            </>
          ) : null}

          {etapa === 2 ? (
            <>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                2. Responsável e Modalidade
              </Text>
              <Text variant="bodySmall" style={styles.helperCopy}>
                Selecione o responsável pelo aluno (para avisos e cobranças via
                WhatsApp) ou cadastre um novo agora mesmo.
              </Text>

              {loadingResponsaveis ? (
                <ActivityIndicator
                  size="small"
                  color={colors.primary}
                  style={{ marginVertical: 12 }}
                />
              ) : (
                <View style={styles.respSection}>
                  {responsaveis.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.respChipsRow}
                    >
                      {responsaveis.map((respUser) => {
                        const rId = respUser.responsavel?.id;
                        const selected = responsavelId === rId;
                        return (
                          <Chip
                            key={rId}
                            selected={selected}
                            icon="account-tie"
                            onPress={() => {
                              setResponsavelId(rId);
                              if (!nomeContatoEntrega) {
                                setNomeContatoEntrega(respUser.nome || "");
                              }
                              if (!telefoneContatoEntrega && respUser.telefone) {
                                setTelefoneContatoEntrega(
                                  mascaraTelefone(respUser.telefone),
                                );
                              }
                              if (formError) setFormError("");
                            }}
                            style={[
                              styles.respChip,
                              selected && styles.respChipSelected,
                            ]}
                            textStyle={
                              selected ? styles.respChipTextSelected : undefined
                            }
                          >
                            {respUser.nome}
                          </Chip>
                        );
                      })}
                    </ScrollView>
                  ) : (
                    <Text variant="bodySmall" style={styles.helperCopy}>
                      Nenhum responsável cadastrado ainda.
                    </Text>
                  )}

                  <Button
                    mode="contained-tonal"
                    icon="account-plus-outline"
                    buttonColor={colors.primaryLight}
                    textColor={colors.text}
                    style={styles.newRespBtn}
                    contentStyle={styles.secondaryBtnContent}
                    onPress={() => setNovoRespModalVisible(true)}
                  >
                    Cadastrar novo responsável
                  </Button>
                </View>
              )}

              <Divider style={styles.divider} />

              <Text variant="labelLarge" style={styles.fieldLabel}>
                Modalidade Principal (Sugestão Inicial)
              </Text>
              <Text variant="bodySmall" style={styles.helperCopy}>
                Sugestão inicial de cadastro — ao vincular o aluno em cada rota
                (Manhã ou Tarde), você pode escolher Ida, Volta e dias da semana
                livremente.
              </Text>
              <SegmentedButtons
                value={modalidade}
                onValueChange={(nova) => {
                  setModalidade(nova);
                  if (nova === "APENAS_VOLTA" && !enderecoDesembarque && enderecoEmbarque) {
                    setEnderecoDesembarque(enderecoEmbarque);
                  }
                }}
                density="small"
                buttons={[
                  { value: "IDA_E_VOLTA", label: "Ida e Volta" },
                  { value: "APENAS_IDA", label: "Só Ida" },
                  { value: "APENAS_VOLTA", label: "Só Volta" },
                ]}
                style={styles.segmented}
              />

              {formError ? (
                <HelperText type="error" visible style={styles.errorText}>
                  {formError}
                </HelperText>
              ) : null}

              <View style={styles.actionsRow}>
                <Button
                  mode="outlined"
                  icon="arrow-left"
                  onPress={() => setEtapa(1)}
                  style={styles.backBtn}
                  contentStyle={styles.secondaryBtnContent}
                  textColor={colors.secondary}
                >
                  Voltar
                </Button>
                <Button
                  mode="contained"
                  icon="arrow-right"
                  contentStyle={[
                    styles.primaryBtnContent,
                    { flexDirection: "row-reverse" },
                  ]}
                  style={styles.primaryBtn}
                  buttonColor={colors.primary}
                  textColor={colors.text}
                  labelStyle={styles.primaryBtnLabel}
                  onPress={handleNextStep2}
                >
                  Continuar
                </Button>
              </View>
            </>
          ) : null}

          {etapa === 3 ? (
            <>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                3. Endereços e Dias Específicos
              </Text>
              <Text variant="bodySmall" style={styles.helperCopy}>
                Configure o endereço padrão do dia a dia e, se precisar, adicione
                dias específicos da semana com outro endereço (ex.: casa do pai na
                segunda de manhã, casa da mãe na quinta à tarde).
              </Text>

              {modalidade === "IDA_E_VOLTA" ? (
                <View style={styles.switchRow}>
                  <Text variant="bodyMedium" style={styles.switchLabel}>
                    Mesmo endereço padrão na ida e na volta
                  </Text>
                  <Switch
                    value={mesmoEndereco}
                    onValueChange={handleToggleMesmoEndereco}
                    color={colors.primary}
                  />
                </View>
              ) : null}

              {modalidade !== "APENAS_VOLTA" ? (
                <TextInput
                  label={
                    modalidade === "IDA_E_VOLTA" && mesmoEndereco
                      ? "Endereço Padrão (Ida e Volta) *"
                      : "Endereço Padrão de Ida (Busca) *"
                  }
                  placeholder="Ex.: Casa da Avó — Rua da Hora, 310 - Espinheiro"
                  mode="outlined"
                  value={enderecoEmbarque}
                  onChangeText={(txt) => {
                    setEnderecoEmbarque(txt);
                    if (mesmoEndereco && modalidade === "IDA_E_VOLTA") {
                      setEnderecoDesembarque(txt);
                    }
                    if (formError) setFormError("");
                  }}
                  left={<TextInput.Icon icon="home-export-outline" />}
                  style={styles.input}
                />
              ) : null}

              {modalidade === "APENAS_VOLTA" ||
              (modalidade === "IDA_E_VOLTA" && !mesmoEndereco) ? (
                <TextInput
                  label="Endereço Padrão de Volta (Entrega) *"
                  placeholder="Ex.: Av. Boa Viagem, 1500 - Boa Viagem"
                  mode="outlined"
                  value={enderecoDesembarque}
                  onChangeText={(txt) => {
                    setEnderecoDesembarque(txt);
                    if (formError) setFormError("");
                  }}
                  left={<TextInput.Icon icon="home-import-outline" />}
                  style={styles.input}
                />
              ) : null}

              <Divider style={styles.divider} />

              {/* Agenda Semanal de Exceções por Dia da Semana */}
              <View style={styles.agendaHeader}>
                <View style={{ flex: 1 }}>
                  <Text variant="labelLarge" style={styles.fieldLabelNoMargin}>
                    Endereços em dias específicos (opcional)
                  </Text>
                  <Text variant="bodySmall" style={styles.agendaSub}>
                    Guarda compartilhada ou atividades em dias certos da semana.
                  </Text>
                </View>
              </View>

              {agendaEnderecos.length > 0 ? (
                <View style={styles.regrasList}>
                  {agendaEnderecos.map((regra) => (
                    <Surface
                      key={regra.id}
                      style={styles.regraCard}
                      elevation={0}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.regraBadgesRow}>
                          <Chip
                            compact
                            style={styles.regraDiaChip}
                            textStyle={styles.regraDiaChipText}
                          >
                            {formatarDiasRegraAgenda(regra.diasSemana)} •{" "}
                            {regra.turno && regra.turno !== "TODOS"
                              ? `${formatarTurnoRegra(regra.turno)} • `
                              : ""}
                            {formatarSentidoRegra(regra.sentido)}
                          </Chip>
                          {regra.apelido ? (
                            <Chip
                              compact
                              style={styles.regraApelidoChip}
                              textStyle={styles.regraApelidoChipText}
                            >
                              {regra.apelido}
                            </Chip>
                          ) : null}
                        </View>
                        <Text variant="bodySmall" style={styles.regraEnderecoText}>
                          {regra.endereco}
                        </Text>
                      </View>
                      <View style={styles.regraActions}>
                        <IconButton
                          icon="pencil-outline"
                          size={18}
                          iconColor={colors.secondary}
                          onPress={() => abrirModalEditarRegra(regra)}
                        />
                        <IconButton
                          icon="trash-can-outline"
                          size={18}
                          iconColor={colors.error}
                          onPress={() => handleRemoverRegra(regra.id)}
                        />
                      </View>
                    </Surface>
                  ))}
                </View>
              ) : null}

              <Button
                mode="contained-tonal"
                icon="calendar-plus"
                buttonColor={colors.primaryLight}
                textColor={colors.text}
                style={styles.addRegraBtn}
                contentStyle={styles.secondaryBtnContent}
                labelStyle={{ fontWeight: "800" }}
                onPress={abrirModalNovaRegra}
              >
                Adicionar dia com outro endereço
              </Button>

              <Divider style={styles.divider} />

              <Text variant="labelLarge" style={styles.fieldLabel}>
                Contato na Entrega (opcional)
              </Text>
              <TextInput
                label="Nome de quem recebe / contato"
                placeholder="Ex.: Mãe Mariana / Portaria"
                mode="outlined"
                value={nomeContatoEntrega}
                onChangeText={setNomeContatoEntrega}
                left={<TextInput.Icon icon="account-check-outline" />}
                style={styles.input}
              />

              <TextInput
                label="WhatsApp / Telefone de contato"
                placeholder="(81) 99999-1234"
                mode="outlined"
                keyboardType="phone-pad"
                value={telefoneContatoEntrega}
                onChangeText={(v) =>
                  setTelefoneContatoEntrega(mascaraTelefone(v))
                }
                left={<TextInput.Icon icon="whatsapp" />}
                style={styles.input}
              />

              {formError ? (
                <HelperText type="error" visible style={styles.errorText}>
                  {formError}
                </HelperText>
              ) : null}

              <View style={styles.actionsRow}>
                <Button
                  mode="outlined"
                  icon="arrow-left"
                  onPress={() => setEtapa(2)}
                  style={styles.backBtn}
                  contentStyle={styles.secondaryBtnContent}
                  textColor={colors.secondary}
                >
                  Voltar
                </Button>
                <Button
                  mode="contained"
                  icon="arrow-right"
                  contentStyle={[
                    styles.primaryBtnContent,
                    { flexDirection: "row-reverse" },
                  ]}
                  style={styles.primaryBtn}
                  buttonColor={colors.primary}
                  textColor={colors.text}
                  labelStyle={styles.primaryBtnLabel}
                  onPress={handleNextStep3}
                >
                  Revisar
                </Button>
              </View>
            </>
          ) : null}

          {etapa === 4 ? (
            <>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                4. Vencimento e Revisão
              </Text>
              <Text variant="bodySmall" style={styles.helperCopy}>
                Defina o dia de vencimento da mensalidade (usado ao gerar
                faturas do mês em lote) e revise os dados.
              </Text>

              <TextInput
                label="Dia de Vencimento da Mensalidade (1 a 31) *"
                placeholder="Ex.: 10"
                mode="outlined"
                keyboardType="number-pad"
                value={diaVencimento}
                onChangeText={(v) => {
                  setDiaVencimento(v.replace(/\D/g, "").slice(0, 2));
                  if (formError) setFormError("");
                }}
                left={<TextInput.Icon icon="calendar-today" />}
                style={styles.input}
              />

              <View style={styles.reviewBox}>
                <View style={styles.reviewRow}>
                  <MaterialCommunityIcons
                    name="account-school"
                    size={20}
                    color={colors.primaryDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text variant="labelSmall" style={styles.reviewLabel}>
                      ALUNO & ESCOLA
                    </Text>
                    <Text variant="titleMedium" style={styles.reviewValue}>
                      {nome.trim()} • {escola.trim()}
                    </Text>
                  </View>
                </View>

                <Divider style={styles.reviewDivider} />

                <View style={styles.reviewRow}>
                  <MaterialCommunityIcons
                    name="account-tie"
                    size={20}
                    color={colors.secondary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text variant="labelSmall" style={styles.reviewLabel}>
                      RESPONSÁVEL & MODALIDADE
                    </Text>
                    <Text variant="bodyMedium" style={styles.reviewValue}>
                      {responsavelSelecionado?.nome || "Selecionado"} •{" "}
                      {modInfo.label}
                    </Text>
                  </View>
                </View>

                <Divider style={styles.reviewDivider} />

                <View style={styles.reviewRow}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={20}
                    color={colors.success}
                  />
                  <View style={{ flex: 1 }}>
                    <Text variant="labelSmall" style={styles.reviewLabel}>
                      ENDEREÇOS PADRÃO & AGENDA SEMANAL
                    </Text>
                    {modalidade !== "APENAS_VOLTA" ? (
                      <Text variant="bodySmall" style={styles.reviewValue}>
                        Ida: {enderecoEmbarque.trim() || "—"}
                      </Text>
                    ) : null}
                    {modalidade !== "APENAS_IDA" ? (
                      <Text variant="bodySmall" style={styles.reviewValue}>
                        Volta:{" "}
                        {(mesmoEndereco && modalidade === "IDA_E_VOLTA"
                          ? enderecoEmbarque.trim()
                          : enderecoDesembarque.trim()) || "—"}
                      </Text>
                    ) : null}
                    {agendaEnderecos.map((r) => (
                      <Text
                        key={r.id}
                        variant="bodySmall"
                        style={styles.reviewAgendaLine}
                      >
                        • {formatarDiasRegraAgenda(r.diasSemana)} (
                        {r.turno && r.turno !== "TODOS"
                          ? `${formatarTurnoRegra(r.turno)} • `
                          : ""}
                        {formatarSentidoRegra(r.sentido)}):{" "}
                        {r.apelido ? `${r.apelido} — ` : ""}
                        {r.endereco}
                      </Text>
                    ))}
                  </View>
                </View>
              </View>

              {formError ? (
                <HelperText type="error" visible style={styles.errorText}>
                  {formError}
                </HelperText>
              ) : null}

              <View style={styles.actionsRow}>
                <Button
                  mode="outlined"
                  icon="arrow-left"
                  onPress={() => setEtapa(3)}
                  disabled={isSubmitting}
                  style={styles.backBtn}
                  contentStyle={styles.secondaryBtnContent}
                  textColor={colors.secondary}
                >
                  Voltar
                </Button>

                <Button
                  mode="contained"
                  icon="check-bold"
                  onPress={handleSubmit}
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  style={styles.primaryBtn}
                  contentStyle={styles.primaryBtnContent}
                  buttonColor={colors.primary}
                  textColor={colors.text}
                  labelStyle={styles.primaryBtnLabel}
                >
                  Salvar aluno
                </Button>
              </View>
            </>
          ) : null}
        </Surface>
      </ScrollView>

      {/* Modal: Adicionar / Editar Dia Específico com Outro Endereço */}
      <Portal>
        <Dialog
          visible={regraModalVisible}
          onDismiss={() => setRegraModalVisible(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>
            {regraEditId ? "Editar endereço do dia" : "Endereço em dia específico"}
          </Dialog.Title>
          <Dialog.Content>
            <ScrollView style={{ maxHeight: 400 }} keyboardShouldPersistTaps="handled">
              <Text variant="labelMedium" style={styles.fieldLabel}>
                1. Em quais dias da semana? *
              </Text>
              <View style={styles.diasChipsWrap}>
                {DIAS_SEMANA.slice(0, 6).map((d) => {
                  const sel = regraDias.includes(d.value);
                  return (
                    <Chip
                      key={d.value}
                      compact
                      selected={sel}
                      onPress={() => toggleDiaRegra(d.value)}
                      style={[
                        styles.diaChip,
                        sel && styles.diaChipSelected,
                      ]}
                      textStyle={sel ? styles.diaChipTextSelected : undefined}
                    >
                      {d.short}
                    </Chip>
                  );
                })}
              </View>

              <Text variant="labelMedium" style={styles.fieldLabel}>
                Qual turno desse(s) dia(s)? *
              </Text>
              <SegmentedButtons
                value={regraTurno}
                onValueChange={setRegraTurno}
                density="small"
                buttons={[
                  { value: "TODOS", label: "Todos" },
                  { value: "MANHA", label: "Só Manhã" },
                  { value: "TARDE", label: "Só Tarde" },
                ]}
                style={styles.segmented}
              />

              <Text variant="labelMedium" style={styles.fieldLabel}>
                Em qual viagem? *
              </Text>
              <SegmentedButtons
                value={regraSentido}
                onValueChange={setRegraSentido}
                density="small"
                buttons={[
                  { value: "IDA", label: "Só Ida" },
                  { value: "VOLTA", label: "Só Volta" },
                  { value: "AMBOS", label: "Ida e Volta" },
                ]}
                style={styles.segmented}
              />

              <Text variant="labelMedium" style={styles.fieldLabel}>
                Identificação rápida (opcional)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.apelidosRow}
              >
                {APELIDOS_RAPIDOS.map((ap) => (
                  <Chip
                    key={ap}
                    compact
                    selected={regraApelido === ap}
                    onPress={() =>
                      setRegraApelido((atual) => (atual === ap ? "" : ap))
                    }
                    style={styles.diaChip}
                  >
                    {ap}
                  </Chip>
                ))}
              </ScrollView>
              <TextInput
                label="Nome do local (ex.: Casa do Pai)"
                mode="outlined"
                dense
                value={regraApelido}
                onChangeText={setRegraApelido}
                style={styles.input}
              />

              <Text variant="labelMedium" style={styles.fieldLabel}>
                Endereço ou Bairro *
              </Text>
              <TextInput
                label="Rua, número e bairro *"
                placeholder="Ex.: Av. Herculano Bandeira, 200 - Pina"
                mode="outlined"
                dense
                value={regraEndereco}
                onChangeText={(txt) => {
                  setRegraEndereco(txt);
                  setRegraLat(null);
                  setRegraLng(null);
                }}
                style={styles.input}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.apelidosRow}
              >
                {BAIRROS_RECIFE.map((b) => (
                  <Chip
                    key={`regra-b-${b.label}`}
                    compact
                    onPress={() => {
                      setRegraEndereco(`${b.label}, Recife - PE`);
                      setRegraLat(b.latitude);
                      setRegraLng(b.longitude);
                    }}
                    style={styles.diaChip}
                  >
                    {b.label}
                  </Chip>
                ))}
              </ScrollView>

              {regraErro ? (
                <HelperText type="error" visible>
                  {regraErro}
                </HelperText>
              ) : null}
            </ScrollView>
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setRegraModalVisible(false)}
              textColor={colors.textSecondary}
            >
              Cancelar
            </Button>
            <Button
              mode="contained"
              buttonColor={colors.primary}
              textColor={colors.text}
              onPress={handleSalvarRegraLocal}
            >
              Confirmar
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {/* Modal: Cadastrar Novo Responsável sem sair do wizard */}
      <Portal>
        <Dialog
          visible={novoRespModalVisible}
          onDismiss={() => !criandoResp && setNovoRespModalVisible(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>
            Novo Responsável
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodySmall" style={styles.helperCopy}>
              Cadastre rapidamente os dados de contato do pai, mãe ou
              responsável para avisos no WhatsApp.
            </Text>

            <TextInput
              label="Nome do Responsável *"
              placeholder="Ex.: Carlos Silva"
              mode="outlined"
              dense
              value={novoRespNome}
              onChangeText={setNovoRespNome}
              style={styles.input}
            />

            <TextInput
              label="WhatsApp / Telefone *"
              placeholder="(81) 99999-1234"
              mode="outlined"
              dense
              keyboardType="phone-pad"
              value={novoRespTelefone}
              onChangeText={(v) => setNovoRespTelefone(mascaraTelefone(v))}
              style={styles.input}
            />

            <TextInput
              label="E-mail (opcional)"
              placeholder="carlos@email.com"
              mode="outlined"
              dense
              keyboardType="email-address"
              autoCapitalize="none"
              value={novoRespEmail}
              onChangeText={setNovoRespEmail}
              style={styles.input}
            />

            {novoRespErro ? (
              <HelperText type="error" visible>
                {novoRespErro}
              </HelperText>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              onPress={() => setNovoRespModalVisible(false)}
              disabled={criandoResp}
              textColor={colors.textSecondary}
            >
              Cancelar
            </Button>
            <Button
              mode="contained"
              buttonColor={colors.primary}
              textColor={colors.text}
              loading={criandoResp}
              disabled={criandoResp}
              onPress={handleCriarNovoResponsavel}
            >
              Salvar responsável
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    color: colors.textSecondary,
  },
  stepHeaderCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  stepHeaderTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stepTag: {
    fontWeight: "800",
    color: colors.primaryDark,
  },
  stepSubtitle: {
    fontWeight: "700",
    color: colors.secondary,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.surfaceVariant,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontWeight: "800",
    color: colors.secondary,
    marginBottom: 4,
  },
  helperCopy: {
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  fieldLabel: {
    color: colors.secondary,
    fontWeight: "700",
    marginBottom: 8,
  },
  fieldLabelNoMargin: {
    color: colors.secondary,
    fontWeight: "800",
  },
  input: {
    marginBottom: 12,
    backgroundColor: colors.surface,
  },
  segmented: {
    marginBottom: 12,
  },
  divider: {
    marginVertical: 14,
  },
  respSection: {
    gap: 10,
  },
  respChipsRow: {
    gap: 8,
    paddingBottom: 4,
  },
  respChip: {
    backgroundColor: colors.surfaceVariant,
  },
  respChipSelected: {
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryDark,
  },
  respChipTextSelected: {
    fontWeight: "700",
    color: colors.secondary,
  },
  newRespBtn: {
    borderRadius: 12,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 12,
  },
  switchLabel: {
    color: colors.secondary,
    fontWeight: "600",
    flex: 1,
  },
  agendaHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  agendaSub: {
    color: colors.textSecondary,
    marginTop: 2,
  },
  regrasList: {
    gap: 8,
    marginBottom: 10,
  },
  regraCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 4,
  },
  regraBadgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  regraDiaChip: {
    backgroundColor: colors.primaryLight,
    borderRadius: 8,
  },
  regraDiaChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#92400E",
  },
  regraApelidoChip: {
    backgroundColor: "#DBEAFE",
    borderRadius: 8,
  },
  regraApelidoChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1E40AF",
  },
  regraEnderecoText: {
    color: colors.text,
    fontWeight: "600",
  },
  regraActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  addRegraBtn: {
    borderRadius: 12,
  },
  diasChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 12,
  },
  apelidosRow: {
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
  reviewBox: {
    backgroundColor: colors.background,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  reviewRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  reviewLabel: {
    color: colors.textSecondary,
    fontWeight: "700",
  },
  reviewValue: {
    color: colors.secondary,
    fontWeight: "700",
    marginTop: 2,
  },
  reviewAgendaLine: {
    color: "#1E40AF",
    fontWeight: "700",
    marginTop: 4,
  },
  reviewDivider: {
    marginVertical: 10,
  },
  errorText: {
    fontWeight: "700",
    marginBottom: 8,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  backBtn: {
    borderRadius: 12,
    borderColor: colors.border,
  },
  secondaryBtnContent: {
    minHeight: 48,
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 12,
  },
  primaryBtnContent: {
    height: 52,
  },
  primaryBtnLabel: {
    fontWeight: "800",
    fontSize: 15,
  },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: 18,
  },
  dialogTitle: {
    fontWeight: "800",
    color: colors.secondary,
  },
});
