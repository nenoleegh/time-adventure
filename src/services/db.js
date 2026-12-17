const DB_NAME = "time-adventure";
const DB_VERSION = 4;
export const BACKUP_STORES = [
  "tasks",
  "ledger",
  "redemptions",
  "reflections",
  "settings",
  "settingHistory",
  "feedbackNotes",
  "teacherImports",
  "courseTemplates",
  "petProfiles",
  "petCareLog",
];

let databasePromise;

export function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("tasks")) {
        const tasks = db.createObjectStore("tasks", { keyPath: "id" });
        tasks.createIndex("date", "date");
        tasks.createIndex("status", "status");
      }

      if (!db.objectStoreNames.contains("ledger")) {
        const ledger = db.createObjectStore("ledger", { keyPath: "id" });
        ledger.createIndex("date", "date");
        ledger.createIndex("taskId", "taskId");
        ledger.createIndex("redemptionId", "redemptionId");
        ledger.createIndex("idempotencyKey", "idempotencyKey", { unique: true });
      }

      if (!db.objectStoreNames.contains("redemptions")) {
        const redemptions = db.createObjectStore("redemptions", { keyPath: "id" });
        redemptions.createIndex("date", "date");
        redemptions.createIndex("weekKey", "weekKey");
        redemptions.createIndex("productId", "productId");
      }

      if (!db.objectStoreNames.contains("reflections")) {
        db.createObjectStore("reflections", { keyPath: "date" });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("settingHistory")) {
        const settingHistory = db.createObjectStore("settingHistory", { keyPath: "id" });
        settingHistory.createIndex("createdAt", "createdAt");
      }
      if (!db.objectStoreNames.contains("feedbackNotes")) {
        const feedbackNotes = db.createObjectStore("feedbackNotes", { keyPath: "id" });
        feedbackNotes.createIndex("date", "date");
      }
      if (!db.objectStoreNames.contains("teacherImports")) {
        const teacherImports = db.createObjectStore("teacherImports", { keyPath: "id" });
        teacherImports.createIndex("date", "date");
      }
      if (!db.objectStoreNames.contains("courseTemplates")) {
        const courseTemplates = db.createObjectStore("courseTemplates", { keyPath: "id" });
        courseTemplates.createIndex("weekday", "weekday");
      }
      if (!db.objectStoreNames.contains("petProfiles")) {
        db.createObjectStore("petProfiles", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("petCareLog")) {
        const petCareLog = db.createObjectStore("petCareLog", { keyPath: "id" });
        petCareLog.createIndex("date", "date");
        petCareLog.createIndex("createdAt", "createdAt");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error);
    };
  });
  return databasePromise;
}

export function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("数据库操作已取消。"));
  });
}

export async function getAll(storeName) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).getAll());
}

export async function getRecord(storeName, key) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).get(key));
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(record);
  await transactionDone(transaction);
  return record;
}

export async function putMany(storeName, records) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  const store = transaction.objectStore(storeName);
  records.forEach((record) => store.put(record));
  await transactionDone(transaction);
  return records;
}

export async function deleteRecord(storeName, key) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).delete(key);
  await transactionDone(transaction);
}

export async function clearStore(storeName) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).clear();
  await transactionDone(transaction);
}

export async function getAllByIndex(storeName, indexName, value) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  const index = transaction.objectStore(storeName).index(indexName);
  return requestToPromise(index.getAll(value));
}

export async function exportDatabase() {
  const data = {};
  for (const name of BACKUP_STORES) data[name] = await getAll(name);
  return {
    format: "time-adventure-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

function isPlainRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const [year, month, day] = String(value).split("-").map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() + 1 === month &&
    parsed.getDate() === day
  );
}

function validClockTime(value) {
  const match = String(value || "").match(/^(\d{2}):(\d{2})$/);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function finiteNumeric(value) {
  return value !== null && value !== "" && Number.isFinite(Number(value));
}

const BACKUP_RECORD_VALIDATORS = {
  tasks(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      validDateKey(record.date) &&
      typeof record.title === "string"
    );
  },
  ledger(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      nonEmptyString(record.createdAt) &&
      validDateKey(record.date) &&
      finiteNumeric(record.amount)
    );
  },
  redemptions(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      nonEmptyString(record.createdAt) &&
      validDateKey(record.date) &&
      nonEmptyString(record.status)
    );
  },
  reflections(record) {
    return isPlainRecord(record) && validDateKey(record.date);
  },
  settings(record) {
    if (!isPlainRecord(record) || !nonEmptyString(record.id)) return false;
    if (record.products === undefined) return true;
    return (
      Array.isArray(record.products) &&
      record.products.every(
        (product) =>
          isPlainRecord(product) &&
          nonEmptyString(product.id) &&
          typeof product.title === "string" &&
          finiteNumeric(product.cost) &&
          finiteNumeric(product.limit),
      )
    );
  },
  settingHistory(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      nonEmptyString(record.createdAt)
    );
  },
  feedbackNotes(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      validDateKey(record.date) &&
      nonEmptyString(record.createdAt) &&
      typeof record.content === "string" &&
      nonEmptyString(record.type)
    );
  },
  teacherImports(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      validDateKey(record.date) &&
      nonEmptyString(record.createdAt)
    );
  },
  courseTemplates(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      typeof record.title === "string" &&
      finiteNumeric(record.weekday) &&
      Number.isInteger(Number(record.weekday)) &&
      Number(record.weekday) >= 0 &&
      Number(record.weekday) <= 6 &&
      validClockTime(record.startTime) &&
      validClockTime(record.endTime) &&
      record.startTime < record.endTime &&
      (!record.effectiveFrom || validDateKey(record.effectiveFrom)) &&
      (!record.effectiveTo || validDateKey(record.effectiveTo))
    );
  },
  petProfiles(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      ["egg", "baby"].includes(record.stage) &&
      isPlainRecord(record.needs) &&
      ["satiety", "hydration", "cleanliness", "mood"].every((need) =>
        finiteNumeric(record.needs[need]),
      )
    );
  },
  petCareLog(record) {
    return (
      isPlainRecord(record) &&
      nonEmptyString(record.id) &&
      nonEmptyString(record.createdAt)
    );
  },
};

export function validateBackupPayload(payload) {
  if (
    payload?.format !== "time-adventure-backup" ||
    !isPlainRecord(payload.data)
  ) {
    throw new Error("这不是时间冒险家的有效备份文件。");
  }
  if (payload.version !== 1) {
    throw new Error("备份版本不受支持，请使用当前版本重新导出。");
  }
  for (const name of BACKUP_STORES) {
    if (!Array.isArray(payload.data[name])) {
      throw new Error(`备份文件缺少“${name}”数据，无法安全恢复。`);
    }
    const validateRecord = BACKUP_RECORD_VALIDATORS[name];
    payload.data[name].forEach((record, index) => {
      if (!validateRecord(record)) {
        throw new Error(
          `备份中的“${name}”第 ${index + 1} 条记录格式不正确，无法安全恢复。`,
        );
      }
    });
  }
  return payload;
}

export async function importDatabase(payload) {
  validateBackupPayload(payload);
  const db = await openDatabase();
  const transaction = db.transaction(BACKUP_STORES, "readwrite");
  for (const name of BACKUP_STORES) {
    const store = transaction.objectStore(name);
    store.clear();
    for (const record of payload.data[name] || []) store.put(record);
  }
  await transactionDone(transaction);
}

export async function clearFamilyData() {
  const db = await openDatabase();
  const transaction = db.transaction(BACKUP_STORES, "readwrite");
  BACKUP_STORES.forEach((name) => transaction.objectStore(name).clear());
  await transactionDone(transaction);
}
