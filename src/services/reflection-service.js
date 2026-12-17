import {
  getRecord,
  openDatabase,
  requestToPromise,
  transactionDone,
} from "./db.js?v=1.14.3";
import { planReflectionReward } from "./ledger-service.js?v=1.14.3";

export function emptyReflection(day) {
  return {
    date: day,
    smooth: "",
    disrupted: "",
    adjust: "",
    visibility: "private",
    createdAt: null,
    updatedAt: null,
  };
}

export async function getReflection(day) {
  return (await getRecord("reflections", day)) ?? emptyReflection(day);
}

export async function saveReflection(day, values) {
  const hasAnyAnswer = [values.smooth, values.disrupted, values.adjust].some(
    (value) => value?.trim(),
  );
  if (!hasAnyAnswer) throw new Error("至少写一句今天想留下的话。");
  const db = await openDatabase();
  const transaction = db.transaction(
    ["reflections", "ledger", "settings"],
    "readwrite",
  );
  const reflectionStore = transaction.objectStore("reflections");
  const ledgerStore = transaction.objectStore("ledger");
  const settingsStore = transaction.objectStore("settings");
  try {
    const [stored, entries, storedSettings] = await Promise.all([
      requestToPromise(reflectionStore.get(day)),
      requestToPromise(ledgerStore.getAll()),
      requestToPromise(settingsStore.get("family")),
    ]);
    const existing = stored ?? emptyReflection(day);
    const now = new Date().toISOString();
    const reflection = {
      ...existing,
      date: day,
      smooth: values.smooth.trim().slice(0, 240),
      disrupted: values.disrupted.trim().slice(0, 240),
      adjust: values.adjust.trim().slice(0, 240),
      visibility: values.visibility === "shared" ? "shared" : "private",
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };
    reflectionStore.put(reflection);
    const rewardPlan = planReflectionReward({
      day,
      entries,
      settings: storedSettings || {},
    });
    if (rewardPlan.entry) ledgerStore.add(rewardPlan.entry);
    await transactionDone(transaction);
    return {
      reflection,
      reward: {
        added: Boolean(rewardPlan.added),
        amount: rewardPlan.amount,
        capped: Boolean(rewardPlan.capped),
      },
    };
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction has already finished or aborted.
    }
    throw error;
  }
}
