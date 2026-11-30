import type { Budget, BudgetStatus, Goal, Transaction } from "../tipos"
import { OPENING_BALANCE, REF_MONTH, monthKey, prevMonthKey, toInputDate } from "./datas"
import { money, round2 } from "./formatacao"

export const inMonth = (list: Transaction[], key: string) =>
  list.filter((t) => monthKey(t.date) === key)

export const monthTotal = (
  list: Transaction[],
  key: string,
  kind: "income" | "expense",
  category?: string,
) =>
  round2(
    inMonth(list, key)
      .filter((t) => t.type === kind && (!category || t.category === category))
      .reduce((sum, t) => sum + Math.abs(t.amount), 0),
  )

// Despesas de consumo: exclui investimentos financeiros e aquisição de bens.
// Essas movimentações continuam aparecendo nos relatórios de movimentação.
export const monthlyConsumptionExpense = (
  list: Transaction[],
  key: string,
) =>
  round2(
    Math.max(
      0,
      monthTotal(list, key, "expense") -
        monthTotal(list, key, "expense", "Investimentos") -
        monthTotal(list, key, "expense", "Bens"),
    ),
  )

export const monthsWithData = (list: Transaction[]) =>
  Array.from(new Set(list.map((t) => monthKey(t.date)))).sort()

export const expenseByCategory = (list: Transaction[], key: string | "year") => {
  const result: Record<string, number> = {}

  list
    .filter(
      (t) =>
        t.type === "expense" &&
        (key === "year"
          ? monthKey(t.date).startsWith(REF_MONTH.slice(0, 4))
          : monthKey(t.date) === key),
    )
    .forEach((t) => {
      result[t.category] = round2(
        (result[t.category] ?? 0) + Math.abs(t.amount),
      )
    })

  return Object.entries(result).sort((a, b) => b[1] - a[1])
}

export const expenseByEstablishment = (
  list: Transaction[],
  key: string | "year",
) => {
  const result: Record<string, number> = {}

  list
    .filter(
      (t) =>
        t.type === "expense" &&
        (key === "year"
          ? monthKey(t.date).startsWith(REF_MONTH.slice(0, 4))
          : monthKey(t.date) === key),
    )
    .forEach((t) => {
      const name = t.establishment?.trim() || t.title
      result[name] = round2(
        (result[name] ?? 0) + Math.abs(t.amount),
      )
    })

  return Object.entries(result).sort((a, b) => b[1] - a[1])
}

// Faixas de alerta do orçamento (RF 3.4).
export const budgetStatus = (percent: number): BudgetStatus => {
  if (percent > 100) return "Estourado"
  if (percent >= 90) return "Risco"
  if (percent > 70) return "Atenção"
  return "Normal"
}

export const statusTone: Record<BudgetStatus, string> = {
  Normal: "green",
  Atenção: "orange",
  Risco: "red",
  Estourado: "red",
}

export const budgetUsage = (
  budget: Budget,
  list: Transaction[],
  key = REF_MONTH,
) => {
  const spent = monthTotal(list, key, "expense", budget.category)
  const percent = budget.limit ? (spent / budget.limit) * 100 : 0

  return {
    spent,
    percent,
    remaining: round2(budget.limit - spent),
    status: budgetStatus(percent),
  }
}

export const summary = (list: Transaction[], key = REF_MONTH) => {
  const prev = prevMonthKey(key)

  const income = monthTotal(list, key, "income")
  const expense = monthTotal(list, key, "expense")
  const prevIncome = monthTotal(list, prev, "income")
  const prevExpense = monthTotal(list, prev, "expense")

  // Comprometimento considera somente despesas de consumo.
  const consumptionExpense = monthlyConsumptionExpense(list, key)

  const allIncome = list
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Math.abs(t.amount), 0)

  const allExpense = list
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Math.abs(t.amount), 0)

  return {
    income,
    expense,
    period: round2(income - expense),
    prevIncome,
    prevExpense,
    prevPeriod: round2(prevIncome - prevExpense),
    balance: round2(OPENING_BALANCE + allIncome - allExpense),
    accumulated: round2(allIncome - allExpense),
    commitment: income
      ? (consumptionExpense / income) * 100
      : 0,
  }
}

// Média mensal de despesas de consumo.
export const averageMonthlyExpense = (list: Transaction[]) => {
  const keys = monthsWithData(list)

  if (!keys.length) return 0

  const total = keys.reduce(
    (sum, key) => sum + monthlyConsumptionExpense(list, key),
    0,
  )

  return round2(total / keys.length)
}

// Economia mensal: receitas menos despesas de consumo.
export const averageMonthlySaving = (list: Transaction[]) => {
  const keys = monthsWithData(list)

  if (!keys.length) return 0

  const total = keys.reduce(
    (sum, key) =>
      sum +
      monthTotal(list, key, "income") -
      monthlyConsumptionExpense(list, key),
    0,
  )

  return round2(total / keys.length)
}

// Classificação do score financeiro (RF 3.10).
export const scoreLevel = (score: number) =>
  score >= 80
    ? "Excelente"
    : score >= 60
      ? "Boa"
      : score >= 40
        ? "Atenção"
        : "Crítica"

/**
 * Calcula o patrimônio registrado até o final de determinado mês.
 * Soma as movimentações de Investimentos e Bens, sem tratar o resultado
 * como avaliação de mercado ou patrimônio líquido atualizado.
 */
const patrimonioRegistradoAte = (
  list: Transaction[],
  key: string,
) =>
  round2(
    list
      .filter(
        (t) =>
          t.type === "expense" &&
          (t.category === "Investimentos" || t.category === "Bens") &&
          monthKey(t.date) <= key,
      )
      .reduce((sum, t) => sum + Math.abs(t.amount), 0),
  )

/**
 * Score de saúde financeira (RF 3.10).
 *
 * Distribuição:
 * Economia: 30 pontos
 * Controle de despesas: 20 pontos
 * Orçamentos: 25 pontos
 * Constância de investimentos: 15 pontos
 * Evolução patrimonial: 10 pontos
 */
export const scoreFor = (
  list: Transaction[],
  budgets: Budget[],
  key = REF_MONTH,
) => {
  const income = monthTotal(list, key, "income")
  const consumptionExpense = monthlyConsumptionExpense(list, key)

  if (!income) return 0

  // Economia: receitas menos despesas de consumo.
  const savingRate = (income - consumptionExpense) / income
  const economy = Math.max(0, Math.min(1, savingRate / 0.2)) * 30

  // Controle: avalia o peso das despesas de consumo sobre a renda.
  const control =
    Math.max(0, Math.min(1, (1 - consumptionExpense / income) / 0.5)) * 20

  // Avalia cada mês usando somente os orçamentos daquele período.
  // Orçamentos antigos sem ano/mês continuam compatíveis com dados locais.
  const last3 = [key, prevMonthKey(key), prevMonthKey(prevMonthKey(key))]

  let cells = 0
  let over = 0

  last3.forEach((mes) => {
    if (!inMonth(list, mes).length) return

    const [ano, numeroMes] = mes.split("-").map(Number)

    const orcamentosDoMes = budgets.filter((budget) => {
      if (budget.year === undefined || budget.month === undefined) {
        return true
      }

      return budget.year === ano && budget.month === numeroMes
    })

    orcamentosDoMes.forEach((budget) => {
      cells += 1

      if (monthTotal(list, mes, "expense", budget.category) > budget.limit) {
        over += 1
      }
    })
  })

  const budgetPts = cells ? 25 * (1 - over / cells) : 25

  // Constância: somente aplicações financeiras contam como investimento.
  const withData = last3.filter((mes) => inMonth(list, mes).length > 0)

  const invMonths = withData.filter(
    (mes) => monthTotal(list, mes, "expense", "Investimentos") > 0,
  ).length

  const constancy = withData.length
    ? (invMonths / withData.length) * 15
    : 0

  // Evolução: compara o patrimônio registrado acumulado entre os meses.
  const previousMonth = prevMonthKey(key)
  const patrimonioAtual = patrimonioRegistradoAte(list, key)
  const patrimonioAnterior = patrimonioRegistradoAte(list, previousMonth)

  const evolution =
    patrimonioAtual > patrimonioAnterior
      ? 10
      : patrimonioAtual > 0
        ? 5
        : 0

  return Math.max(
    0,
    Math.min(
      100,
      Math.round(economy + control + budgetPts + constancy + evolution),
    ),
  )
}

export type Insight = {
  id: string
  tone: "danger" | "warn" | "info"
  text: string
}

export const findReserve = (goals: Goal[]) =>
  goals.find((g) => g.kind === "reserve") ??
  goals.find(
    (g) =>
      g.kind === undefined &&
      g.name.toLowerCase().includes("reserva"),
  )

export const sortByDateDesc = (list: Transaction[]) =>
  [...list].sort((a, b) => {
    const d = toInputDate(b.date).localeCompare(toInputDate(a.date))
    return d !== 0 ? d : b.id - a.id
  })

// Insights e alertas (RF 3.5).
export const buildInsights = (
  list: Transaction[],
  budgets: Budget[],
  goals: Goal[],
  key = REF_MONTH,
): Insight[] | null => {
  const prev = prevMonthKey(key)
  const current = inMonth(list, key)

  if (current.length < 1) return null

  const result: Insight[] = []

  budgets.forEach((budget) => {
    const usage = budgetUsage(budget, list, key)

    if (usage.status === "Estourado") {
      result.push({
        id: `over-${budget.id}`,
        tone: "danger",
        text: `Seu gasto com ${budget.category.toLowerCase()} ultrapassou o limite definido em ${money(usage.spent - budget.limit)}.`,
      })
    } else if (usage.status === "Risco") {
      result.push({
        id: `risk-${budget.id}`,
        tone: "warn",
        text: `Você já utilizou ${Math.round(usage.percent)}% do orçamento de ${budget.category.toLowerCase()} neste mês.`,
      })
    } else if (usage.status === "Atenção") {
      result.push({
        id: `watch-${budget.id}`,
        tone: "info",
        text: `Atenção: ${Math.round(usage.percent)}% do orçamento de ${budget.category.toLowerCase()} já foi utilizado.`,
      })
    }
  })

  const enoughHistory =
    current.length >= 3 && inMonth(list, prev).length >= 3

  if (enoughHistory) {
    expenseByCategory(list, key).forEach(([category, value]) => {
      const before = monthTotal(list, prev, "expense", category)

      if (
        before > 0 &&
        category !== "Investimentos" &&
        category !== "Bens"
      ) {
        const growth = ((value - before) / before) * 100

        if (growth >= 30) {
          result.push({
            id: `grow-${category}`,
            tone: "warn",
            text: `Seus gastos com ${category.toLowerCase()} aumentaram ${Math.round(growth)}% em relação ao mês anterior.`,
          })
        }
      }
    })

    const income = monthTotal(list, key, "income")
    const prevIncome = monthTotal(list, prev, "income")

    if (prevIncome > 0 && income < prevIncome * 0.9) {
      result.push({
        id: "income-drop",
        tone: "danger",
        text: `Sua receita mensal apresentou redução de ${Math.round(((prevIncome - income) / prevIncome) * 100)}% em comparação ao período anterior.`,
      })
    }

    const reserve = findReserve(goals)
    const daily = averageMonthlyExpense(list) / 30

    if (reserve && daily > 0) {
      const days = Math.floor(reserve.saved / daily)

      if (days < 180) {
        result.push({
          id: "reserve",
          tone: "warn",
          text: `Sua reserva financeira atual cobre apenas ${days} dias de despesas médias.`,
        })
      }
    }
  }

  const subscriptions = current.filter(
    (t) =>
      t.type === "expense" &&
      t.recurring &&
      t.category === "Assinaturas",
  )

  if (subscriptions.length >= 2) {
    const total = subscriptions.reduce(
      (sum, t) => sum + Math.abs(t.amount),
      0,
    )

    result.push({
      id: "subs",
      tone: "info",
      text: `Você tem ${subscriptions.length} assinaturas recorrentes somando ${money(total)} por mês. Vale revisar se todas ainda são necessárias.`,
    })
  }

  return result
}

const groupExpenses = (
  list: Transaction[],
  pick: (t: Transaction) => string,
) => {
  const result: Record<string, number> = {}

  list
    .filter((t) => t.type === "expense")
    .forEach((t) => {
      const key = pick(t)
      result[key] = round2(
        (result[key] ?? 0) + Math.abs(t.amount),
      )
    })

  return Object.entries(result).sort((a, b) => b[1] - a[1])
}

export const categoryTotals = (list: Transaction[]) =>
  groupExpenses(list, (t) => t.category)

export const establishmentTotals = (list: Transaction[]) =>
  groupExpenses(
    list,
    (t) => t.establishment?.trim() || t.title,
  )

export const sumKind = (
  list: Transaction[],
  kind: "income" | "expense",
) =>
  round2(
    list
      .filter((t) => t.type === kind)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0),
  )