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
