import { getAll, putRecord } from "./db.js?v=1.14.3";
import { makeId } from "../utils/id.js";
import {
  hasEntry,
  ledgerBalance,
  reflectionKey,
  rewardKey,
} from "./ledger-rules.js";
import { getSettings } from "./settings-service.js?v=1.14.3";
import {
  DEFAULT_SETTINGS,
  rewardBudgetUsed,
} from "./reward-rules.js?v=1.14.3";
import { FEATURES } from "../config/features.js?v=1.14.3";

export async function getLedger() {
  const entries = await getAll("ledger");
  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getBalance() {
  return ledgerBalance(await getLedger());
}

export async function addLedgerEntry(record) {
  const entries = await getLedger();
  if (record.idempotencyKey && hasEntry(entries, record.idempotencyKey)) {
    return { added: false, entry: entries.find((item) => item.idempotencyKey === record.idempotencyKey) };
  }
  const entry = {
    id: makeId("ledger"),
    createdAt: new Date().toISOString(),
    ...record,
  };
  await putRecord("ledger", entry);
  return { added: true, entry };
}

export async function awardTask(task) {
  if (!FEATURES.rewards) return { added: false, amount: 0, disabled: true };
  const entries = await getLedger();
  const settings = await getSettings();
  const plan = planTaskReward({ task, entries, settings });
  if (!plan.entry) {
    return {
      added: false,
      amount: 0,
      capped: Boolean(plan.capped),
    };
  }
  const result = await addLedgerEntry(plan.entry);
  return {
    added: result.added,
    amount: result.added ? plan.amount : 0,
    capped: Boolean(plan.capped),
  };
}

export function planTaskReward({ task, entries = [], settings = {} }) {
  if (!FEATURES.rewards) {
    return { added: false, amount: 0, disabled: true, entry: null };
  }
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
  const key = rewardKey(task.id);
  if (hasEntry(entries, key)) {
    return { added: false, amount: 0, capped: false, entry: null };
  }
  const alreadyRewarded = rewardBudgetUsed(entries, task.date);
  const configuredCap = Number(mergedSettings.dailyRewardCap);
  const dailyCap = Number.isFinite(configuredCap)
    ? configuredCap
    : DEFAULT_SETTINGS.dailyRewardCap;
  const remaining = Math.max(0, dailyCap - alreadyRewarded);
  if (remaining === 0) {
    return { added: false, amount: 0, capped: true, entry: null };
  }
  const configuredAmount = Math.max(
    0,
    Number(mergedSettings.completionReward) || 0,
  );
  const amount = Math.min(configuredAmount, remaining);
  if (amount <= 0) {
    return { added: false, amount: 0, capped: false, entry: null };
  }
  return {
    added: true,
    amount,
    capped: amount < configuredAmount,
    entry: {
      id: makeId("ledger"),
      createdAt: new Date().toISOString(),
      amount,
      type: "reward",
      reason: `完成：${task.title}`,
      date: task.date,
      taskId: task.id,
      idempotencyKey: key,
      capped: amount < configuredAmount,
    },
  };
}

export async function awardReflection(day) {
  if (!FEATURES.rewards) return { added: false, amount: 0, disabled: true };
  const entries = await getLedger();
  const settings = await getSettings();
  const plan = planReflectionReward({ day, entries, settings });
  if (!plan.entry) {
    return {
      added: false,
      amount: 0,
      capped: Boolean(plan.capped),
    };
  }
  const result = await addLedgerEntry(plan.entry);
  return {
    added: result.added,
    amount: result.added ? plan.amount : 0,
    capped: Boolean(plan.capped),
  };
}

export function planReflectionReward({ day, entries = [], settings = {} }) {
  if (!FEATURES.rewards) {
    return { added: false, amount: 0, disabled: true, entry: null };
  }
  const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
  const key = reflectionKey(day);
  if (hasEntry(entries, key)) {
    return { added: false, amount: 0, capped: false, entry: null };
  }
  const configuredAmount = Math.max(
    0,
    Number(mergedSettings.reflectionReward) || 0,
  );
  if (configuredAmount <= 0) {
    return { added: false, amount: 0, capped: false, entry: null };
  }
  const alreadyRewarded = rewardBudgetUsed(entries, day);
  const configuredCap = Number(mergedSettings.dailyRewardCap);
  const dailyCap = Number.isFinite(configuredCap)
    ? configuredCap
    : DEFAULT_SETTINGS.dailyRewardCap;
  const remaining = Math.max(0, dailyCap - alreadyRewarded);
  if (remaining === 0) {
    return { added: false, amount: 0, capped: true, entry: null };
  }
  const amount = Math.min(configuredAmount, remaining);
  return {
    added: true,
    amount,
    capped: amount < configuredAmount,
    entry: {
      id: makeId("ledger"),
      createdAt: new Date().toISOString(),
      amount,
      type: "reward",
      reason: "完成晚间复盘",
      date: day,
      idempotencyKey: key,
      capped: amount < configuredAmount,
    },
  };
}

export async function addManualAdjustment({ amount, date, reason }) {
  if (!Number.isInteger(amount) || amount === 0) throw new Error("调整值需要是非零整数。");
  if (!reason?.trim()) throw new Error("请填写调整原因。");
  return addLedgerEntry({
    amount,
    type: "adjustment",
    reason: reason.trim(),
    date,
    idempotencyKey: makeId("adjustment"),
  });
}
