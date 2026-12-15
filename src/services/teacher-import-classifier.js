const LABELS = ["task", "feedback", "ignore"];
const ALPHA = 0.45;

const TRAINING_EXAMPLES = [
  ["task", "订正错题并练计算"],
  ["task", "完成练习册第57页"],
  ["task", "每日一题选做"],
  ["task", "整理错题本"],
  ["task", "抄写重点词语每个两遍"],
  ["task", "写四问四答"],
  ["task", "背诵第40页对话"],
  ["task", "预习书本第33页"],
  ["task", "阅读民间故事完成阅读手册"],
  ["task", "根据作业登记补写并订正"],
  ["task", "继续完成生字和词语"],
  ["task", "批注说明方法至少五处"],
  ["task", "完成练习卷并订正"],
  ["task", "修改习作"],
  ["task", "熟读课文和知识清单"],
  ["task", "家默第三单元句子"],
  ["task", "完成一张手抄报"],
  ["task", "复习知识清单"],
  ["task", "尝试默写知识清单"],
  ["task", "练习册可安排完成一部分"],
  ["task", "把课堂笔记补充完整"],
  ["task", "未修改好的同学请继续修改习作"],
  ["task", "用二号本写一篇作文仿写"],
  ["task", "背书本第32页内容"],
  ["task", "补充通知周一交英语作业卷子"],
  ["task", "周一交语文练习卷"],
  ["task", "完成小练笔第一二面电子档可收藏"],
  ["task", "练习册部分内容大部分同学已完成"],
  ["task", "朗读英语知识清单熟读课本内容"],
  ["task", "在对应时间段内完成听说模拟"],
  ["task", "完善书本第59页Step3"],
  ["task", "阅读书本第57页文章并完成小题"],
  ["task", "模拟计算比赛练习"],
  ["task", "规划周末活动并用A4纸制作规划表"],
  ["task", "听说模拟练习并读课文内容"],
  ["task", "听说和复习"],
  ["task", "复习书本内容并订正作业本"],
  ["task", "一般疑问句仍不是很掌握订正作业本"],
  ["feedback", "表扬练习册A+的同学"],
  ["feedback", "批评试卷没交的同学"],
  ["feedback", "缺交作业的学生"],
  ["feedback", "少做作业的同学"],
  ["feedback", "没有按时完成作业的同学"],
  ["feedback", "还没订正的同学"],
  ["feedback", "错题未订正名单"],
  ["feedback", "本周被评为语文学霸"],
  ["feedback", "语文之星名单"],
  ["feedback", "今日作业完成情况反馈"],
  ["feedback", "课堂作业提交情况汇总"],
  ["feedback", "以下同学需要加强背诵"],
  ["feedback", "未按时提交后面补交"],
  ["feedback", "今天查练习册订正较好的同学"],
  ["feedback", "作业完成情况如下"],
  ["feedback", "听写全对获得表扬"],
  ["feedback", "数学书未按量完成"],
  ["feedback", "还有作业至今未完成"],
  ["feedback", "缺交同学名单"],
  ["feedback", "周末练习全对的同学"],
  ["feedback", "前面单元还有漏做请补"],
  ["feedback", "部分作业明天交"],
  ["feedback", "阅读手册和文言文未交的同学"],
  ["feedback", "作业本和练习册已发下去请自查补写"],
  ["ignore", "今天学习了第十七课第一课时"],
  ["ignore", "课堂学习了解决问题"],
  ["ignore", "老师评讲了练习卷"],
  ["ignore", "学习了书本第三十二页内容"],
  ["ignore", "完成了课堂练习"],
  ["ignore", "已经在校完成一部分"],
  ["ignore", "可参考下面图片内容"],
  ["ignore", "how can we stay healthy"],
  ["ignore", "we should"],
  ["ignore", "今天作业"],
  ["ignore", "作业布置"],
  ["ignore", "作业反馈最后一张图"],
  ["ignore", "课堂情况"],
  ["ignore", "第一课时"],
  ["ignore", "图一"],
  ["ignore", "课堂完成了练习册第40页"],
  ["ignore", "课堂上完成了这部分练习"],
  ["ignore", "温馨提醒听说训练链接可用微信登录练习"],
  ["ignore", "课堂讲解了听说模拟测试题型和注意事项"],
  ["ignore", "课堂上学习了英语对话和项目内容"],
  ["ignore", "本周值日生名单请家长知悉接送时间"],
  ["ignore", "中午午读完成数学计算竞赛"],
  ["ignore", "今天留堂了部分同学晚一点离校"],
];

const FEATURE_RULES = [
  [/表扬|优秀|全对|满分|之星|学霸/, "signal:praise"],
  [/批评|缺交|未交|少做|未完成|未按时|未能按时|补交/, "signal:criticism"],
  [/订正|错题|修改/, "signal:correction"],
  [/预习|复习|背诵|默读|熟读|朗读|批注|听说/, "signal:study"],
  [/完成|抄写|默写|听写|练习|阅读|整理|写|做|补写|补完|制作|规划|完善|模拟/, "signal:action"],
  [/今天学习|课堂学习|课堂情况|老师评讲|评讲|讲解了|学习了|课堂上学习|第一课时/, "signal:class-intro"],
  [/图片|如图|参考下面|最后一张图|图一/, "signal:image-note"],
  [/作业反馈|完成情况|提交情况|以下同学|名单/, "signal:report"],
  [/今天作业|作业布置|作业如下|作业为/, "signal:heading"],
  [/温馨提醒|温馨提示|通知|链接|微信号|家长|时间节点/, "signal:notice"],
  [/留堂|离校|值日|竞赛|评价|注意事项/, "signal:school-event"],
];

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\d+/g, "#")
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function featuresFor(text) {
  const normalized = normalize(text);
  const features = new Set();
  for (let size = 2; size <= 4; size += 1) {
    for (let index = 0; index <= normalized.length - size; index += 1) {
      features.add(`${size}:${normalized.slice(index, index + size)}`);
    }
  }
  for (const [pattern, feature] of FEATURE_RULES) {
    if (pattern.test(normalized)) features.add(feature);
  }
  return [...features];
}

function train() {
  const counts = Object.fromEntries(
    LABELS.map((label) => [label, { documents: 0, features: new Map() }]),
  );
  const vocabulary = new Set();
  for (const [label, text] of TRAINING_EXAMPLES) {
    counts[label].documents += 1;
    for (const feature of featuresFor(text)) {
      vocabulary.add(feature);
      counts[label].features.set(
        feature,
        (counts[label].features.get(feature) || 0) + 1,
      );
    }
  }
  const totalDocuments = TRAINING_EXAMPLES.length;
  for (const label of LABELS) {
    counts[label].tokenTotal = [...counts[label].features.values()].reduce(
      (sum, value) => sum + value,
      0,
    );
  }
  return { counts, vocabularySize: vocabulary.size, totalDocuments };
}

const MODEL = train();

export function classifyTeacherImportSegment(text) {
  const features = featuresFor(text);
  const scores = {};
  for (const label of LABELS) {
    const classCounts = MODEL.counts[label];
    let score = Math.log(classCounts.documents / MODEL.totalDocuments);
    const denominator =
      classCounts.tokenTotal + ALPHA * MODEL.vocabularySize;
    for (const feature of features) {
      const count = classCounts.features.get(feature) || 0;
      score += Math.log((count + ALPHA) / denominator);
    }
    scores[label] = score;
  }
  const bestScore = Math.max(...Object.values(scores));
  const weights = Object.fromEntries(
    LABELS.map((label) => [label, Math.exp(scores[label] - bestScore)]),
  );
  const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
  const probabilities = Object.fromEntries(
    LABELS.map((label) => [label, weights[label] / total]),
  );
  const label = LABELS.reduce(
    (best, candidate) =>
      probabilities[candidate] > probabilities[best] ? candidate : best,
    LABELS[0],
  );
  return {
    label,
    confidence: probabilities[label],
    probabilities,
  };
}
