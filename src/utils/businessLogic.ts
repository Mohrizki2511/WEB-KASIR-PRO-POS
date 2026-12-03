import {
  AutoPoPreviewSummary,
  BranchStock,
  DailyStockMutationRow,
  OpnameLossItem,
  OpnameLossSummary,
  PkmCalculationItem,
  PriceCluster,
  Product,
  PurchaseOrderItem,
  Shift,
  ShiftDateFilter,
  StockLog,
  Supplier,
  Transaction,
} from '../types/models';
import { FormatUtils } from './formatUtils';

export function roundClusterPrice(raw: number, roundingStep: number): number {
  if (raw <= 0) return 0;
  if (roundingStep > 1) {
    return Math.max(roundingStep, Math.round(raw / roundingStep) * roundingStep);
  }
  return Math.round(raw);
}

export function calculateClusterSellPrice(
  cluster: PriceCluster | null | undefined,
  costPrice: number,
  fallbackSellPrice: number
): number {
  if (!cluster || !cluster.isActive || cluster.grossMarginPercent <= 0 || cluster.grossMarginPercent >= 99.5 || costPrice <= 0) {
    return fallbackSellPrice;
  }
  const raw = costPrice / (1 - cluster.grossMarginPercent / 100);
  return roundClusterPrice(raw, cluster.roundingStep);
}

export function applyBranchStockAndCluster(
  master: Product,
  branchId: string,
  branchStock: BranchStock | undefined,
  cluster: PriceCluster | null | undefined
): Product {
  const resolvedStock = branchStock ? branchStock.stock : branchId.trim() ? 0 : master.stock;
  const resolvedMinStock = branchStock ? branchStock.minStock : master.minStock;
  const masterSell = master.masterSellPrice > 0 ? master.masterSellPrice : master.sellPrice;
  const masterUnits = master.masterAdditionalUnits.length > 0 ? master.masterAdditionalUnits : master.additionalUnits;
  const masterTiers = master.masterWholesaleTiers.length > 0 ? master.masterWholesaleTiers : master.wholesaleTiers;
  const activeCluster =
    cluster && cluster.isActive && cluster.grossMarginPercent > 0 && cluster.grossMarginPercent < 99.5
      ? cluster
      : null;

  const effectiveSell =
    activeCluster && master.costPrice > 0
      ? calculateClusterSellPrice(activeCluster, master.costPrice, masterSell)
      : masterSell;
  const priceRatio = activeCluster && masterSell > 0 && effectiveSell > 0 ? effectiveSell / masterSell : 1;

  const scaledUnits =
    activeCluster && master.costPrice > 0
      ? masterUnits.map((opt) => ({
          ...opt,
          sellPrice:
            opt.sellPrice > 0 && masterSell > 0
              ? roundClusterPrice(opt.sellPrice * priceRatio, activeCluster.roundingStep)
              : calculateClusterSellPrice(activeCluster, master.costPrice * opt.conversionFactor, opt.sellPrice),
        }))
      : masterUnits;

  const scaledTiers =
    activeCluster && master.costPrice > 0
      ? masterTiers.map((tier) => ({
          ...tier,
          unitPrice:
            masterSell > 0 ? roundClusterPrice(tier.unitPrice * priceRatio, activeCluster.roundingStep) : effectiveSell,
        }))
      : masterTiers;

  return {
    ...master,
    sellPrice: effectiveSell,
    stock: resolvedStock,
    minStock: resolvedMinStock,
    additionalUnits: scaledUnits,
    wholesaleTiers: scaledTiers,
    masterSellPrice: masterSell,
    masterAdditionalUnits: masterUnits,
    masterWholesaleTiers: masterTiers,
    appliedClusterId: activeCluster?.id || '',
    appliedClusterName: activeCluster?.name || '',
    appliedMarginPercent: activeCluster?.grossMarginPercent || 0,
    displayMinCapacity: branchStock?.displayMinCapacity ?? master.displayMinCapacity,
    maxStockCapacity: branchStock?.maxStockCapacity ?? master.maxStockCapacity,
    pkmQty: branchStock?.pkmQty ?? master.pkmQty,
    inTransitQty: branchStock?.inTransitQty ?? master.inTransitQty,
    leadTimeDays: branchStock?.leadTimeDays ?? master.leadTimeDays,
    safetyStockDays: branchStock?.safetyStockDays ?? master.safetyStockDays,
    shelfLifeDays: branchStock?.shelfLifeDays ?? master.shelfLifeDays,
    pkmWindowDays: branchStock?.pkmWindowDays ?? master.pkmWindowDays,
    minItemOrderQty: branchStock?.minItemOrderQty ?? master.minItemOrderQty,
    skipBelowMinor: branchStock?.skipBelowMinor ?? master.skipBelowMinor,
    avgDailySales: branchStock?.avgDailySales ?? master.avgDailySales,
    reservedQty: branchStock?.reservedQty ?? master.reservedQty,
    badStockQty: branchStock?.badStockQty ?? master.badStockQty,
    isActiveAtBranch: branchStock?.isActiveAtBranch ?? master.isActiveAtBranch,
  };
}

export function computeSuggestedOrderQty(
  needQty: number,
  minorQty: number,
  minItemOrderQty: number,
  skipBelowMinor: boolean
): { suggestedQty: number; isSkipped: boolean; skipReason: string } {
  if (needQty <= 0) return { suggestedQty: 0, isSkipped: false, skipReason: '' };
  const m = Math.max(1, minorQty);
  const minItem = Math.max(1, minItemOrderQty);
  if (skipBelowMinor && needQty < m) {
    return {
      suggestedQty: 0,
      isSkipped: true,
      skipReason: `Kebutuhan (${needQty}) di bawah kelipatan Minor (${m})`,
    };
  }
  const effectiveBase = Math.max(needQty, minItem);
  const rounded = Math.floor((effectiveBase + m - 1) / m) * m;
  return { suggestedQty: rounded, isSkipped: false, skipReason: '' };
}

export function buildPkmCalculations(
  branchId: string,
  masterProducts: Product[],
  branchStocksMap: Record<string, BranchStock>,
  branchTxs: Transaction[],
  windowDaysOverride?: number | null,
  todayApiOverride?: string
): PkmCalculationItem[] {
  const todayStr = todayApiOverride || FormatUtils.todayApiDate();
  const maxWindow = Math.min(90, Math.max(7, windowDaysOverride ?? 56));
  const todayMs = FormatUtils.parseTimestampMillis(`${todayStr} 12:00:00`) || Date.now();
  const minCutoffStr = FormatUtils.toApiDateKey(new Date(todayMs - maxWindow * 86400000).toISOString());

  const dailySalesByProduct: Record<string, Record<string, number>> = {};
  branchTxs
    .filter((tx) => tx.status.toUpperCase() === 'COMPLETED')
    .forEach((tx) => {
      const dStr = tx.businessDate.trim() || FormatUtils.toApiDateKey(tx.createdAt);
      if (dStr.length === 10 && dStr >= minCutoffStr && dStr <= todayStr) {
        tx.items.forEach((item) => {
          const baseQty = item.baseQty > 0 ? item.baseQty : item.qty * Math.max(1, item.conversionFactor);
          if (!dailySalesByProduct[item.productId]) dailySalesByProduct[item.productId] = {};
          dailySalesByProduct[item.productId][dStr] = (dailySalesByProduct[item.productId][dStr] || 0) + baseQty;
        });
      }
    });

  return masterProducts
    .filter((p) => p.isActive)
    .map((master) => {
      const bs = branchStocksMap[master.id];
      const currentStock = bs ? bs.stock : !branchId.trim() ? master.stock : 0;
      const inTransit = bs?.inTransitQty ?? 0;
      const minor = Math.max(1, master.minorQty);
      const leadTime = Math.max(1, bs?.leadTimeDays ?? master.leadTimeDays);
      const safetyDays = Math.max(0, bs?.safetyStockDays ?? master.safetyStockDays);
      const displayMin = Math.max(0, bs?.displayMinCapacity ?? master.displayMinCapacity);
      const maxCap = Math.max(0, bs?.maxStockCapacity ?? master.maxStockCapacity);
      const shelfLife = Math.max(0, bs?.shelfLifeDays ?? master.shelfLifeDays);
      const windowDays = Math.min(90, Math.max(7, windowDaysOverride ?? bs?.pkmWindowDays ?? master.pkmWindowDays));
      const minItemOrder = Math.max(1, bs?.minItemOrderQty ?? master.minItemOrderQty);
      const skipBelowMinor = bs?.skipBelowMinor ?? master.skipBelowMinor;
      const minStockBase = bs?.minStock ?? master.minStock;

      const cutoffStr = FormatUtils.toApiDateKey(new Date(todayMs - windowDays * 86400000).toISOString());
      const productDayMap = dailySalesByProduct[master.id] || {};
      const dayQtys = Object.entries(productDayMap)
        .filter(([k, v]) => k >= cutoffStr && k <= todayStr && v > 0)
        .map(([, v]) => v)
        .sort((a, b) => a - b);

      let excludedSpikes = 0;
      let cleanSum = 0;
      if (dayQtys.length >= 4) {
        const mean = dayQtys.reduce((a, b) => a + b, 0) / dayQtys.length;
        const variance = dayQtys.reduce((acc, q) => acc + (q - mean) ** 2, 0) / dayQtys.length;
        const stddev = Math.sqrt(variance);
        const median =
          dayQtys.length % 2 === 1
            ? dayQtys[Math.floor(dayQtys.length / 2)]
            : (dayQtys[dayQtys.length / 2 - 1] + dayQtys[dayQtys.length / 2]) / 2;
        const spikeThreshold = Math.max(mean + 2 * stddev, median * 2.5);
        for (const q of dayQtys) {
          if (spikeThreshold > 0 && q > spikeThreshold) {
            excludedSpikes++;
          } else {
            cleanSum += q;
          }
        }
      } else {
        cleanSum = dayQtys.reduce((a, b) => a + b, 0);
      }

      const avgDaily = dayQtys.length > 0 ? Math.round((cleanSum / windowDays) * 100) / 100 : bs?.avgDailySales ?? 0;
      const leadDemand = Math.ceil(avgDaily * leadTime);
      const safetyQty = Math.ceil(avgDaily * safetyDays);
      const rawPkm = leadDemand + safetyQty;
      const floorMin = Math.max(displayMin, minStockBase);
      const expiryCap = shelfLife > 0 && avgDaily > 0 ? Math.max(1, Math.floor(avgDaily * shelfLife)) : Number.MAX_SAFE_INTEGER;
      const upperCap = maxCap > 0 ? Math.min(maxCap, expiryCap) : expiryCap;

      let recommendedPkm = Math.max(rawPkm, floorMin);
      if (upperCap < Number.MAX_SAFE_INTEGER) {
        recommendedPkm = upperCap < floorMin ? Math.max(0, upperCap) : Math.min(upperCap, Math.max(floorMin, rawPkm));
      }

      const prevPkm = bs?.pkmQty ?? 0;
      const evalPkm = prevPkm > 0 ? prevPkm : recommendedPkm;
      const needQty = Math.max(0, evalPkm - (currentStock + inTransit));
      const { suggestedQty, isSkipped, skipReason } = computeSuggestedOrderQty(
        needQty,
        minor,
        minItemOrder,
        skipBelowMinor
      );

      return {
        productId: master.id,
        sku: master.sku,
        productName: master.name,
        unit: master.unit,
        currentStock,
        inTransitQty: inTransit,
        minorQty: minor,
        leadTimeDays: leadTime,
        safetyStockDays: safetyDays,
        displayMinCapacity: displayMin,
        maxStockCapacity: maxCap,
        shelfLifeDays: shelfLife,
        windowDays,
        activeSalesDays: dayQtys.length,
        excludedSpikeDays: excludedSpikes,
        avgDailySales: avgDaily,
        safetyStockQty: safetyQty,
        rawPkmQty: rawPkm,
        previousPkmQty: prevPkm,
        recommendedPkmQty: recommendedPkm,
        minItemOrderQty: minItemOrder,
        skipBelowMinor,
        needQty,
        suggestedOrderQty: suggestedQty,
        isSkippedBelowMinor: isSkipped,
        skipReason,
      };
    })
    .sort((a, b) => b.suggestedOrderQty - a.suggestedOrderQty || a.productName.toLowerCase().localeCompare(b.productName.toLowerCase()));
}

export function buildAutoPoPreview(
  branchId: string,
  branchName: string,
  masterProducts: Product[],
  pkmCalcs: PkmCalculationItem[],
  suppliers: Supplier[]
): AutoPoPreviewSummary {
  const productsById = new Map(masterProducts.map((p) => [p.id, p]));
  const eligibleItems: PurchaseOrderItem[] = [];
  const skippedItems: PurchaseOrderItem[] = [];

  for (const calc of pkmCalcs) {
    if (calc.needQty <= 0) continue;
    const master = productsById.get(calc.productId);
    if (!master) continue;
    const linkedSupplier = suppliers.find((s) => s.isActive && s.productIds.includes(master.id));
    const evalPkm = calc.previousPkmQty > 0 ? calc.previousPkmQty : calc.recommendedPkmQty;
    const poItem: PurchaseOrderItem = {
      productId: master.id,
      sku: master.sku,
      productName: master.name,
      unit: master.unit,
      supplierId: linkedSupplier?.id || '',
      supplierName: linkedSupplier?.name || '',
      pkmQty: evalPkm,
      currentStock: calc.currentStock,
      inTransitQty: calc.inTransitQty,
      needQty: calc.needQty,
      minorQty: calc.minorQty,
      minItemOrderQty: calc.minItemOrderQty,
      suggestedQty: calc.suggestedOrderQty,
      orderedQty: calc.suggestedOrderQty,
      unitCostPrice: master.costPrice,
      estimatedSubtotal: calc.suggestedOrderQty * master.costPrice,
      isBkl: master.isBkl,
      isSkippedBelowMinor: calc.isSkippedBelowMinor,
      skipReason: calc.skipReason,
    };
    if (calc.isSkippedBelowMinor || calc.suggestedOrderQty <= 0) {
      skippedItems.push(poItem);
    } else {
      eligibleItems.push(poItem);
    }
  }

  const warnings: string[] = [];
  const bySup = new Map<string, PurchaseOrderItem[]>();
  for (const item of eligibleItems) {
    if (!item.supplierId) continue;
    const arr = bySup.get(item.supplierId) || [];
    arr.push(item);
    bySup.set(item.supplierId, arr);
  }
  bySup.forEach((list, supId) => {
    const sup = suppliers.find((s) => s.id === supId);
    if (!sup) return;
    const sumAmt = list.reduce((a, b) => a + b.estimatedSubtotal, 0);
    const sumQty = list.reduce((a, b) => a + b.orderedQty, 0);
    if (sup.minOrderAmount > 0 && sumAmt < sup.minOrderAmount) {
      warnings.push(`${sup.name}: Total ${FormatUtils.formatRupiah(sumAmt)} di bawah min. nota ${FormatUtils.formatRupiah(sup.minOrderAmount)}`);
    }
    if (sup.minOrderQty > 0 && sumQty < sup.minOrderQty) {
      warnings.push(`${sup.name}: Total ${sumQty} unit di bawah min. order ${sup.minOrderQty} unit`);
    }
  });

  return {
    branchId,
    branchName,
    eligibleItems,
    skippedItems,
    totalOrderQty: eligibleItems.reduce((a, b) => a + b.orderedQty, 0),
    totalEstimatedAmount: eligibleItems.reduce((a, b) => a + b.estimatedSubtotal, 0),
    supplierMinNoteWarnings: warnings,
  };
}

export function buildDailyStockMutations(
  logs: StockLog[],
  productSkuById: Record<string, string>
): DailyStockMutationRow[] {
  if (logs.length === 0) return [];
  const grouped = new Map<string, { dateKey: string; prodKey: string; list: StockLog[] }>();

  for (const log of logs) {
    if (!log.productId && !log.productName) continue;
    const dateKey = FormatUtils.toApiDateKey(log.createdAt) || '-';
    const prodKey = log.productId || log.productName;
    const mapKey = `${dateKey}__${prodKey}`;
    const existing = grouped.get(mapKey);
    if (existing) existing.list.push(log);
    else grouped.set(mapKey, { dateKey, prodKey, list: [log] });
  }

  const inTypes = new Set(['IN', 'BL_IN', 'RETURN_REJECT_ACCEPT', 'RETURN_BTA_IN', 'RETURN_BL_IN']);
  const matInTypes = new Set(['TRANSFER_IN', 'TRANSFER_CANCEL']);
  const outTypes = new Set(['OUT', 'RETURN_BTA', 'RETURN_BRP', 'RETURN_BKE']);
  const matOutTypes = new Set(['TRANSFER_OUT', 'BL_DC_OUT']);

  const rows: DailyStockMutationRow[] = [];
  grouped.forEach(({ dateKey, prodKey, list }) => {
    const ordered = [...list].sort(
      (a, b) => FormatUtils.parseTimestampMillis(a.createdAt) - FormatUtils.parseTimestampMillis(b.createdAt) || a.id.localeCompare(b.id)
    );
    const firstLog = ordered[0];
    const lastLog = ordered[ordered.length - 1];
    const openingStock = firstLog.stockBefore;
    const saleQty = -ordered.filter((l) => l.type.toUpperCase() === 'SALE').reduce((s, l) => s + l.qtyChange, 0);
    const inQty = ordered.filter((l) => inTypes.has(l.type.toUpperCase())).reduce((s, l) => s + l.qtyChange, 0);
    const matInQty = ordered.filter((l) => matInTypes.has(l.type.toUpperCase())).reduce((s, l) => s + l.qtyChange, 0);
    const outQty = -ordered.filter((l) => outTypes.has(l.type.toUpperCase())).reduce((s, l) => s + l.qtyChange, 0);
    const matOutQty = -ordered.filter((l) => matOutTypes.has(l.type.toUpperCase())).reduce((s, l) => s + l.qtyChange, 0);
    const blInQty = ordered.filter((l) => l.type.toUpperCase() === 'BL_IN').reduce((s, l) => s + l.qtyChange, 0);
    const btaOutQty = -ordered.filter((l) => l.type.toUpperCase() === 'RETURN_BTA').reduce((s, l) => s + l.qtyChange, 0);
    const brpOutQty = -ordered.filter((l) => l.type.toUpperCase() === 'RETURN_BRP').reduce((s, l) => s + l.qtyChange, 0);
    const bkeOutQty = -ordered.filter((l) => l.type.toUpperCase() === 'RETURN_BKE').reduce((s, l) => s + l.qtyChange, 0);
    const opnameQty = ordered.filter((l) => l.type.toUpperCase().startsWith('OPNA')).reduce((s, l) => s + l.qtyChange, 0);
    const voidQty = ordered.filter((l) => l.type.toUpperCase() === 'VOID').reduce((s, l) => s + l.qtyChange, 0);

    const inNote = blInQty > 0 ? `BL:${blInQty}` : '';
    const outReturnParts: string[] = [];
    if (btaOutQty > 0) outReturnParts.push(`BTA:${btaOutQty}`);
    if (brpOutQty > 0) outReturnParts.push(`BRP:${brpOutQty}`);
    if (bkeOutQty > 0) outReturnParts.push(`BKE:${bkeOutQty}`);

    const formulaClosing = openingStock - saleQty + inQty + matInQty - outQty - matOutQty + opnameQty + voidQty;
    const closingStock = formulaClosing === lastLog.stockAfter ? formulaClosing : lastLog.stockAfter;
    const resolvedName = [...ordered].reverse().find((l) => l.productName.trim())?.productName || prodKey;
    const resolvedSku = ordered.find((l) => l.sku.trim())?.sku || productSkuById[firstLog.productId] || '';

    rows.push({
      date: dateKey,
      productId: firstLog.productId,
      productName: resolvedName,
      sku: resolvedSku,
      openingStock,
      saleQty,
      inQty,
      matInQty,
      outQty,
      matOutQty,
      blInQty,
      btaOutQty,
      brpOutQty,
      bkeOutQty,
      inNote,
      outReturnNote: outReturnParts.join(' '),
      opnameQty,
      voidQty,
      closingStock,
    });
  });

  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.productName.toLowerCase().localeCompare(b.productName.toLowerCase()));
}

export function buildOpnameLossSummary(logs: StockLog[], products: Product[]): OpnameLossSummary {
  const opnameLogs = logs
    .filter((l) => l.type.toUpperCase().startsWith('OPNA'))
    .sort(
      (a, b) =>
        FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.id.localeCompare(a.id)
    );

  if (opnameLogs.length === 0) {
    return {
      items: [],
      totalRecords: 0,
      shortageRecords: 0,
      surplusRecords: 0,
      totalShortageUnits: 0,
      totalSurplusUnits: 0,
      totalPotentialLossCost: 0,
      totalPotentialLossRevenue: 0,
      totalSurplusCost: 0,
      netCostImpact: 0,
    };
  }

  const byId = new Map(products.filter((p) => p.id).map((p) => [p.id, p]));
  const bySku = new Map(products.filter((p) => p.sku).map((p) => [p.sku.toLowerCase(), p]));
  const byName = new Map(products.filter((p) => p.name).map((p) => [p.name.toLowerCase(), p]));

  const items: OpnameLossItem[] = opnameLogs.map((log) => {
    const prod =
      byId.get(log.productId) ||
      (log.sku ? bySku.get(log.sku.toLowerCase()) : undefined) ||
      (log.productName ? byName.get(log.productName.toLowerCase()) : undefined);
    const unitCost = prod?.costPrice ?? 0;
    const unitSell = prod?.sellPrice ?? 0;
    const shortageUnits = log.qtyChange < 0 ? -log.qtyChange : 0;
    const surplusUnits = log.qtyChange > 0 ? log.qtyChange : 0;
    return {
      log,
      sku: log.sku || prod?.sku || '',
      unit: prod?.unit || 'pcs',
      unitCost,
      unitSellPrice: unitSell,
      potentialLossCost: shortageUnits * unitCost,
      potentialLossRevenue: shortageUnits * unitSell,
      surplusCostValue: surplusUnits * unitCost,
    };
  });

  const totalLossCost = items.reduce((s, i) => s + i.potentialLossCost, 0);
  const totalLossRevenue = items.reduce((s, i) => s + i.potentialLossRevenue, 0);
  const totalSurplusCost = items.reduce((s, i) => s + i.surplusCostValue, 0);

  return {
    items,
    totalRecords: items.length,
    shortageRecords: items.filter((i) => i.log.qtyChange < 0).length,
    surplusRecords: items.filter((i) => i.log.qtyChange > 0).length,
    totalShortageUnits: items.reduce((s, i) => s + (i.log.qtyChange < 0 ? -i.log.qtyChange : 0), 0),
    totalSurplusUnits: items.reduce((s, i) => s + (i.log.qtyChange > 0 ? i.log.qtyChange : 0), 0),
    totalPotentialLossCost: totalLossCost,
    totalPotentialLossRevenue: totalLossRevenue,
    totalSurplusCost,
    netCostImpact: totalSurplusCost - totalLossCost,
  };
}

export function filterShiftsByDate(
  shifts: Shift[],
  filter: ShiftDateFilter,
  customFrom: string,
  customTo: string
): Shift[] {
  if (filter === ShiftDateFilter.ALL) return shifts;
  let dateFrom = '';
  let dateTo = '';
  if (filter === ShiftDateFilter.TODAY) {
    dateFrom = FormatUtils.todayApiDate();
    dateTo = dateFrom;
  } else if (filter === ShiftDateFilter.LAST_7_DAYS) {
    dateFrom = FormatUtils.dateOffsetApiDate(6);
    dateTo = FormatUtils.todayApiDate();
  } else if (filter === ShiftDateFilter.THIS_MONTH) {
    dateFrom = FormatUtils.monthStartApiDate();
    dateTo = FormatUtils.todayApiDate();
  } else if (filter === ShiftDateFilter.CUSTOM) {
    dateFrom = customFrom || FormatUtils.todayApiDate();
    dateTo = customTo || dateFrom;
  }
  return shifts.filter((s) => {
    const o = FormatUtils.toApiDateKey(s.openedAt);
    const c = FormatUtils.toApiDateKey(s.closedAt);
    return (o.length === 10 && o >= dateFrom && o <= dateTo) || (c.length === 10 && c >= dateFrom && c <= dateTo);
  });
}
