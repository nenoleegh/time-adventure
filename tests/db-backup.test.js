import test from "node:test";
import assert from "node:assert/strict";
import {
  BACKUP_STORES,
  validateBackupPayload,
} from "../src/services/db.js";

function validPayload() {
  return {
    format: "time-adventure-backup",
    version: 1,
    exportedAt: "2026-10-29T00:00:00.000Z",
    data: Object.fromEntries(BACKUP_STORES.map((name) => [name, []])),
  };
}

test("backup validation accepts a complete version 1 backup", () => {
  assert.equal(validateBackupPayload(validPayload()).format, "time-adventure-backup");
});

test("backup validation rejects unsupported or incomplete files before import", () => {
  assert.throws(
    () => validateBackupPayload({ ...validPayload(), version: 2 }),
    /版本不受支持/,
  );
  const incomplete = validPayload();
  delete incomplete.data.petCareLog;
  assert.throws(
    () => validateBackupPayload(incomplete),
    /缺少/,
  );
});

test("backup validation accepts well-formed records for every store", () => {
  const payload = validPayload();
  payload.data.tasks.push({
    id: "task_1",
    date: "2026-12-17",
    title: "完成练习册",
  });
  payload.data.ledger.push({
    id: "ledger_1",
    createdAt: "2026-12-17T08:00:00.000Z",
    date: "2026-12-17",
    amount: 10,
  });
  payload.data.redemptions.push({
    id: "redeem_1",
    createdAt: "2026-12-17T08:00:00.000Z",
    date: "2026-12-17",
    status: "pending",
  });
  payload.data.reflections.push({ date: "2026-12-17" });
  payload.data.settings.push({
    id: "family",
    products: [
      { id: "game_1", title: "游戏时间", cost: 10, limit: 1 },
    ],
  });
  payload.data.settingHistory.push({
    id: "rule_1",
    createdAt: "2026-12-17T08:00:00.000Z",
  });
  payload.data.feedbackNotes.push({
    id: "feedback_1",
    date: "2026-12-17",
    createdAt: "2026-12-17T08:00:00.000Z",
    content: "示例反馈",
    type: "praise",
  });
  payload.data.teacherImports.push({
    id: "import_1",
    date: "2026-12-17",
    createdAt: "2026-12-17T08:00:00.000Z",
  });
  payload.data.courseTemplates.push({
    id: "course_1",
    title: "语文",
    weekday: 1,
    startTime: "08:00",
    endTime: "08:40",
    effectiveFrom: "2026-09-01",
    effectiveTo: "",
  });
  payload.data.petProfiles.push({
    id: "active",
    stage: "egg",
    needs: {
      satiety: 80,
      hydration: 80,
      cleanliness: 90,
      mood: 90,
    },
  });
  payload.data.petCareLog.push({
    id: "petcare_1",
    createdAt: "2026-12-17T08:00:00.000Z",
  });

  assert.equal(validateBackupPayload(payload).format, "time-adventure-backup");
});

test("backup validation rejects malformed records before replacing local data", () => {
  const badCourse = validPayload();
  badCourse.data.courseTemplates.push({ id: "course_1" });
  assert.throws(
    () => validateBackupPayload(badCourse),
    /courseTemplates.*格式不正确/,
  );

  const badPet = validPayload();
  badPet.data.petProfiles.push({
    id: "active",
    stage: "baby",
    needs: { satiety: 80 },
  });
  assert.throws(
    () => validateBackupPayload(badPet),
    /petProfiles.*格式不正确/,
  );

  const badTask = validPayload();
  badTask.data.tasks.push({ id: "task_1", date: "not-a-date", title: "任务" });
  assert.throws(
    () => validateBackupPayload(badTask),
    /tasks.*格式不正确/,
  );
});
