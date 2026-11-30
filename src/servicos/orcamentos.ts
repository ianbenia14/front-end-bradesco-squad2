import type { Budget } from "../tipos"
import { budgetColorOf, budgetIcons } from "../dados/orcamentos"
import { REF_MONTH } from "../utilitarios/datas"
import { categoriasApi, orcamentosApi } from "./apiFinancas"
import type { Categoria, Orcamento, OrcamentoEntrada } from "./apiFinancas"

let categoriasEmCache: Categoria[] | null = null

const categorias = async () => {
  if (!categoriasEmCache) categoriasEmCache = await categoriasApi.listar()
  return categoriasEmCache
}

const idDaCategoria = async (nome: string): Promise<number> => {
  const categoria = (await categorias()).find(
    (c) => c.tipo === "DESPESA" && c.nome === nome,
  )

  if (!categoria) {
    throw new Error(`A categoria "${nome}" não foi encontrada no servidor.`)
  }

  return categoria.id
}

/** Ano e mês do mês de referência atual. */
const periodo = () => {
  const [ano, mes] = REF_MONTH.split("-").map(Number)
  return { ano, mes }
}

/** Converte um orçamento da API sem perder sua referência mensal. */
const paraFront = (o: Orcamento): Budget => ({
  id: o.id,
  category: o.categoriaNome,
  icon: budgetIcons[o.categoriaNome] ?? "wallet",
  limit: o.limite,
  color: budgetColorOf(o.categoriaNome),
  year: o.ano,
  month: o.mes,
})

const paraApi = async (
  usuarioId: number,
  b: Budget,
): Promise<OrcamentoEntrada> => ({
  usuarioId,
  categoriaId: await idDaCategoria(b.category),
  ...periodo(),
  limite: b.limit,
})

/** Carrega os orçamentos do mês de referência para a tela de Orçamentos. */
export const carregarOrcamentos = async (
  usuarioId: number,
): Promise<Budget[]> => {
  const { ano, mes } = periodo()

  return (await orcamentosApi.listar(usuarioId, ano, mes)).map(paraFront)
}

/**
 * Carrega os orçamentos dos meses informados.
 * Usado pelo score para comparar cada mês com seus próprios limites.
 */
export const carregarOrcamentosHistoricos = async (
  usuarioId: number,
  meses: string[],
): Promise<Budget[]> => {
  const periodos = Array.from(new Set(meses))
    .filter((mes) => /^\d{4}-\d{2}$/.test(mes))
    .sort()

  const resultados = await Promise.all(
    periodos.map(async (periodoMes) => {
      const [ano, mes] = periodoMes.split("-").map(Number)
      return orcamentosApi.listar(usuarioId, ano, mes)
    }),
  )

  return resultados.flat().map(paraFront)
}

/** Cria (id nulo) ou atualiza um orçamento no mês de referência. */
export const gravarOrcamento = async (
  usuarioId: number,
  b: Budget,
  id: number | null,
): Promise<Budget> => {
  const corpo = await paraApi(usuarioId, b)

  const salvo =
    id === null
      ? await orcamentosApi.criar(corpo)
      : await orcamentosApi.atualizar(id, corpo)

  return paraFront(salvo)
}

export const excluirOrcamento = (id: number) => orcamentosApi.excluir(id)