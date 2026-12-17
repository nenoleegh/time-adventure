import {
  getAll,
  openDatabase,
  requestToPromise,
  transactionDone,
} from "./db.js?v=1.14.3";
import { makeId } from "../utils/id.js";
import { dateKey, weekKey } from "../utils/date.js";
import { normalizeSettingsRecord } from "./settings-service.js?v=1.14.3";
import { hasEntry, refundKey, spendKey } from "./ledger-rules.js";
import { validateRedemption } from "./reward-rules.js?v=1.14.3";
import { FEATURES } from "../config/features.js?v=1.14.3";

async function allRedemptions() {
  const items = await getAll("redemptions");
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getRedemptions() {
  return allRedemptions();
}

export async function requestRedemption(productId) {
  if (!FEATURES.rewards) throw new Error("奖励模块暂未启用。");
  const db = await openDatabase();
  const transaction = db.transaction(
    ["redemptions", "ledger", "settings"],
    "readwrite",
  );
  const redemptionStore = transaction.objectStore("redemptions");
  const ledgerStore = transaction.objectStore("ledger");
  const settingsStore = transaction.objectStore("settings");
  try {
    const [redemptions, entries, storedSettings] = await Promise.all([
      requestToPromise(redemptionStore.getAll()),
      requestToPromise(ledgerStore.getAll()),
      requestToPromise(settingsStore.get("family")),
    ]);
    const settings = normalizeSettingsRecord(storedSettings);
    const product = settings.products.find((item) => item.id === productId);
    const day = dateKey();
    const week = weekKey(day);
    const validation = validateRedemption({
      product,
      redemptions,
      entries,
      settings,
      day,
      week,
    });
    if (!validation.ok) throw new Error(validation.reason);
    const now = new Date().toISOString();
    const redemption = {
      id: makeId("redeem"),
      productId: product.id,
      title: product.title,
      cost: product.cost,
      minuteValue: product.minuteValue,
      kind: product.kind,
      date: day,
      weekKey: week,
      createdAt: now,
      status: "pending",
      approvedAt: null,
      redeemedAt: null,
      rejectedAt: null,
      rejectReason: "",
    };
    redemptionStore.add(redemption);
    ledgerStore.add({
      id: makeId("ledger"),
      createdAt: now,
      amount: -product.cost,
      type: "spend",
      reason: `申请：${product.title}`,
      date: day,
      redemptionId: redemption.id,
      idempotencyKey: spendKey(redemption.id),
    });
    await transactionDone(transaction);
    return redemption;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction has already finished or aborted.
    }
    throw error;
  }
}

async function transition(id, allowedStatuses, changes) {
  const db = await openDatabase();
  const transaction = db.transaction("redemptions", "readwrite");
  const store = transaction.objectStore("redemptions");
  try {
    const redemption = await requestToPromise(store.get(id));
    if (!redemption) throw new Error("没有找到这张兑换申请。");
    if (!allowedStatuses.includes(redemption.status)) {
      throw new Error("这张兑换申请的状态已经变化，请刷新后再试。");
    }
    const saved = { ...redemption, ...changes };
    store.put(saved);
    await transactionDone(transaction);
    return saved;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction has already finished or aborted.
    }
    throw error;
  }
}

async function refundAndTransition(id, allowedStatuses, changes, reasonPrefix) {
  const db = await openDatabase();
  const transaction = db.transaction(
    ["redemptions", "ledger"],
    "readwrite",
  );
  const redemptionStore = transaction.objectStore("redemptions");
  const ledgerStore = transaction.objectStore("ledger");
  try {
    const [redemption, entries] = await Promise.all([
      requestToPromise(redemptionStore.get(id)),
      requestToPromise(ledgerStore.getAll()),
    ]);
    if (!redemption) throw new Error("没有找到这张兑换申请。");
    if (!allowedStatuses.includes(redemption.status)) {
      throw new Error("这张兑换申请的状态已经变化，请刷新后再试。");
    }
    const refundIdempotencyKey = refundKey(redemption.id);
    if (
      hasEntry(entries, spendKey(redemption.id)) &&
      !hasEntry(entries, refundIdempotencyKey)
    ) {
      ledgerStore.add({
        id: makeId("ledger"),
        createdAt: new Date().toISOString(),
        amount: redemption.cost,
        type: "refund",
        reason: `${reasonPrefix}：${redemption.title}`,
        date: dateKey(),
        redemptionId: redemption.id,
        idempotencyKey: refundIdempotencyKey,
      });
    }
    const saved = { ...redemption, ...changes };
    redemptionStore.put(saved);
    await transactionDone(transaction);
    return saved;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction has already finished or aborted.
    }
    throw error;
  }
}

export async function approveRedemption(id) {
  if (!FEATURES.rewards) throw new Error("奖励模块暂未启用。");
  return transition(id, ["pending"], {
    status: "approved",
    approvedAt: new Date().toISOString(),
  });
}

export async function rejectRedemption(id, reason) {
  if (!FEATURES.rewards) throw new Error("奖励模块暂未启用。");
  if (!reason?.trim()) throw new Error("请填写不通过的具体原因。");
  return refundAndTransition(
    id,
    ["pending"],
    {
      status: "rejected",
      rejectedAt: new Date().toISOString(),
      rejectReason: reason.trim(),
    },
    "退回",
  );
}

export async function markRedeemed(id) {
  if (!FEATURES.rewards) throw new Error("奖励模块暂未启用。");
  return transition(id, ["approved"], {
    status: "redeemed",
    redeemedAt: new Date().toISOString(),
  });
}

export async function cancelRedemption(id) {
  if (!FEATURES.rewards) throw new Error("奖励模块暂未启用。");
  return refundAndTransition(
    id,
    ["pending"],
    {
      status: "cancelled",
      rejectedAt: new Date().toISOString(),
      rejectReason: "由孩子取消申请",
    },
    "取消退回",
  );
}
