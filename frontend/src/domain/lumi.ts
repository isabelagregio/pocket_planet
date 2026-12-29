import { categoryName, goalName, labels } from '../i18n'
import { goalPercent, money, monthKey, summarizeTransactions, type Category, type World } from './world'

export type LumiIntent = 'spending' | 'goals' | 'subscriptions' | 'flow'
const patterns: Record<LumiIntent, RegExp> = {
  spending: /spend|spent|expense|gasto|gastei|despesa|categoria|category/,
  goals: /goal|meta|viagem|jap[aã]o|japan|emergency|reserva|saving|poupan/,
  subscriptions: /subscription|assinatura|recurring|recorrente|spotify|netflix/,
  flow: /balance|cash flow|income|month|saldo|receita|m[eê]s/,
}

export function answerLumi(world: World, question: string, intent?: LumiIntent, now = new Date()) {
  const month = monthKey(0, now)
  const summary = summarizeTransactions(world.transactions, month)
  const copy = labels(world.language)
  const isPortuguese = world.language === 'pt-BR'
  const route = intent ?? (['subscriptions', 'goals', 'spending', 'flow'] as const)
    .find((key) => patterns[key].test(question.toLowerCase()))

  switch (route) {
    case 'subscriptions': {
      const services = world.transactions.filter((item) =>
        item.category === 'subscriptions' && item.kind === 'expense' && item.date.startsWith(month))
      if (!services.length) return copy.lumiNoSubscriptions
      const total = money(summary.spending.subscriptions ?? 0, world)
      const names = [...new Set(services.map((service) => service.description))].slice(0, 8).join(', ')
      return isPortuguese
        ? `As transações marcadas como assinaturas somam ${total} neste mês. Seus registros incluem ${names}.`
        : `Transactions marked as subscriptions total ${total} this month. Your records include ${names}.`
    }
    case 'goals': {
      const goals = world.goals.map((goal) => `${goalName(goal.kind, world.language)} (${goalPercent(goal)}%)`).join(' · ')
      return isPortuguese ? `O progresso das suas metas está assim: ${goals}.` : `Here’s how far along your goals are: ${goals}.`
    }
    case 'spending': {
      const sorted = (Object.entries(summary.spending) as [Category, number][]).sort((a, b) => b[1] - a[1])
      if (!sorted.length) return copy.lumiNoSpending
      const [category, amount] = sorted[0]
      const title = categoryName(category, world.language)
      const share = Math.round(amount / summary.expenses * 100)
      return isPortuguese
        ? `${title} foi sua maior categoria neste mês. Foram ${money(amount, world)}, ou ${share}% dos gastos do mês.`
        : `${title} was your biggest category this month at ${money(amount, world)}, or ${share}% of the month’s expenses.`
    }
    case 'flow':
      return isPortuguese
        ? `Neste mês, entraram ${money(summary.income, world)} e saíram ${money(summary.expenses, world)}. O saldo líquido é ${money(summary.balance, world)}.`
        : `This month you recorded ${money(summary.income, world)} in income and ${money(summary.expenses, world)} in expenses. Your net cash flow is ${money(summary.balance, world)}.`
    default:
      return copy.lumiUnknown
  }
}
