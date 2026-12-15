import test from "node:test";
import assert from "node:assert/strict";
import { classifyTeacherImportSegment } from "../src/services/teacher-import-classifier.js";
import { parseTeacherMessage } from "../src/services/teacher-import-rules.js";

test("bayesian classifier separates task, feedback and class narration", () => {
  const cases = [
    ["完成第62页练习并订正", "task"],
    ["把课本第46页预习一下", "task"],
    ["以下同学没有按时订正", "feedback"],
    ["本周作业提交情况", "feedback"],
    ["今天完成了课堂练习", "ignore"],
    ["参考最后一张图片", "ignore"],
  ];
  for (const [text, expected] of cases) {
    const result = classifyTeacherImportSegment(text);
    assert.equal(result.label, expected, text);
    assert.ok(result.confidence >= 0.6, `${text}: ${result.confidence}`);
  }
});

test("bayesian second layer can keep an implicit task without an explicit cue", () => {
  const parsed = parseTeacherMessage(
    `语文-示例老师
作业：
1.把课堂笔记补充完整。`,
    {
      today: "2026-11-15",
      settings: { identifiers: [] },
      now: new Date(2026, 10, 15, 10, 0),
    },
  );
  assert.ok(parsed.tasks.some((task) => task.title === "把课堂笔记补充完整"));
});

test("bayesian second layer rejects class narration even when it contains a task keyword", () => {
  const parsed = parseTeacherMessage(
    `数学-示例老师
课堂完成了练习册第40页。`,
    {
      today: "2026-11-15",
      settings: { identifiers: [] },
      now: new Date(2026, 10, 15, 10, 0),
    },
  );
  assert.equal(parsed.tasks.length, 0);
});

test("recent mixed messages preserve message dates and distinguish tasks from reminders", () => {
  const parsed = parseTeacherMessage(
    `英语-示例老师
12.7英语学习情况反馈
2️⃣作业
1.在对应时间段内完成听说模拟
温馨提醒：听说训练链接可用不同微信号登录练习！

数学-示例老师
12.8数学
一、作业
1.订正启智33-36（明天继续检查）

语文-示例老师
12.10语文
今天作业：
1.规划周末活动，用A4纸制作一份规划表。
其中91、92、93部分作业明天交。

英语-示例老师
12.10英语学习情况反馈
2️⃣作业
1.听说、复习、周五堂练
2.默写知识清单，明天默写`,
    {
      today: "2026-12-15",
      settings: { identifiers: ["90", "示例孩子"] },
      now: new Date(2026, 11, 15, 19, 0),
    },
  );
  const listening = parsed.tasks.find((task) => task.title.includes("听说模拟"));
  assert.ok(listening);
  assert.equal(listening.date, "2026-12-07");
  const correction = parsed.tasks.find((task) => task.title.includes("启智33-36"));
  assert.ok(correction);
  assert.equal(correction.date, "2026-12-08");
  assert.equal(correction.deadlineNote, "明天检查");
  const planner = parsed.tasks.find((task) => task.title.includes("规划表"));
  assert.ok(planner);
  assert.equal(planner.date, "2026-12-10");
  assert.equal(
    parsed.tasks.some((task) => task.title.includes("温馨提醒")),
    false,
  );
  assert.equal(
    parsed.tasks.some((task) => task.title.includes("部分作业明天交")),
    false,
  );
  const review = parsed.tasks.find((task) => task.title.startsWith("听说、复习"));
  assert.ok(review);
  assert.equal(review.date, "2026-12-10");
  const dictation = parsed.tasks.find(
    (task) => task.title === "默写知识清单，明天默写",
  );
  assert.ok(dictation);
  assert.equal(dictation.date, "2026-12-10");
});

test("class narration at the start of homework line does not hide following tasks", () => {
  const parsed = parseTeacherMessage(
    `语文-示例老师
12.15语文
今天学习了22课，完成22课一号本，并背诵第五自然段。`,
    {
      today: "2026-12-15",
      settings: { identifiers: ["90", "示例孩子"] },
      now: new Date(2026, 11, 15, 19, 0),
    },
  );
  assert.deepEqual(
    parsed.tasks.map((task) => task.title),
    ["完成22课一号本", "背诵第五自然段"],
  );
  assert.ok(parsed.tasks.every((task) => task.date === "2026-12-15"));
});
