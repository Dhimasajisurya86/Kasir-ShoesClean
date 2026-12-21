import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireMenu } from '../lib/auth';
import { ORDER_ITEM_SUMMARY_SELECT } from './orders';

const router = Router();
router.use(requireMenu('/'));

function getPeriodStart(period: string): Date | null {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'today') return start;
  if (period === 'week') {
    start.setDate(start.getDate() - 6);
    return start;
  }
  if (period === 'all') return null;
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

router.get('/', async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const period = String(req.query.period || 'month');
    const periodStart = getPeriodStart(period);
    const chartDays = period === 'today' ? 1 : period === 'week' ? 7 : 14;
    const chartStart = new Date();
    chartStart.setHours(0, 0, 0, 0);
    chartStart.setDate(chartStart.getDate() - (chartDays - 1));

    const [
      periodTransactions,
      allTransactions,
      unpaidOrders,
      orderCountsRaw,
      activeOrders,
      chartTx,
    ] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          shopId,
          ...(periodStart ? { transactionDate: { gte: periodStart } } : {}),
        },
      }),
      prisma.transaction.findMany({
        where: { shopId },
        select: { type: true, amount: true },
      }),
      prisma.order.findMany({
        where: {
          shopId,
          status: { not: 'CANCELLED' },
          paymentStatus: { in: ['UNPAID', 'DP'] },
        },
        select: { totalAmount: true, paidAmount: true },
      }),
      prisma.order.groupBy({
        by: ['status'],
        where: { shopId },
        _count: { _all: true },
      }),
      prisma.order.findMany({
        where: {
          shopId,
          status: { in: ['QUEUE', 'WASHING', 'DRYING', 'READY'] },
        },
        include: {
          customer: true,
          items: { select: ORDER_ITEM_SUMMARY_SELECT, orderBy: { id: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      prisma.transaction.findMany({
        where: {
          shopId,
          transactionDate: { gte: chartStart },
        },
      }),
    ]);

    const periodIncome = periodTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
    const periodExpense = periodTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);

    const allTimeIncome = allTransactions
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + t.amount, 0);
    const allTimeExpense = allTransactions
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalReceivable = unpaidOrders.reduce(
      (sum, o) => sum + Math.max(0, o.totalAmount - o.paidAmount),
      0
    );

    const statusCounts: Record<string, number> = {
      QUEUE: 0,
      WASHING: 0,
      DRYING: 0,
      READY: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const row of orderCountsRaw) {
      statusCounts[row.status] = row._count._all;
    }

    const dailyMap = new Map<string, { date: string; label: string; income: number; expense: number }>();
    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' });
      dailyMap.set(key, { date: key, label, income: 0, expense: 0 });
    }
    for (const tx of chartTx) {
      const key = tx.transactionDate.toISOString().slice(0, 10);
      const bucket = dailyMap.get(key);
      if (bucket) {
        if (tx.type === 'INCOME') bucket.income += tx.amount;
        else bucket.expense += tx.amount;
      }
    }

    res.json({
      period,
      summary: {
        income: periodIncome,
        expense: periodExpense,
        netProfit: periodIncome - periodExpense,
        allTimeBalance: allTimeIncome - allTimeExpense,
        totalReceivable,
        unpaidOrderCount: unpaidOrders.length,
      },
      statusCounts,
      activeOrders,
      dailyChart: Array.from(dailyMap.values()),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
