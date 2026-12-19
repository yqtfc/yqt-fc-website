/** 浏览器保存钩子与 CI 共用的数据规则；金额以整数分储存，避免浮点误差。 */
export function parseYuan(input) {
  const raw = String(input).trim();
  if (raw === '') return null;
  if (!/^-?\d+(\.\d{0,2})?$/.test(raw)) throw new Error('金额最多保留两位小数');
  const negative = raw.startsWith('-'),
    [whole, fraction = ''] = raw.replace('-', '').split('.');
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(value)) throw new Error('金额超出支持范围');
  return negative ? -value : value;
}
export const yuan = (cents) => (cents == null ? '' : (cents / 100).toFixed(2));
/** Astro 会把未加引号的 YAML 日期序列化成 UTC 零点；内容模型统一用日历日期。 */
export function calendarDates(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(value))
    return value.slice(0, 10);
  if (Array.isArray(value)) return value.map(calendarDates);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, calendarDates(v)]));
  return value;
}
export function realDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const requireValue = (condition, message) => {
  if (!condition) throw new Error(message);
};
const sum = (rows) => rows.reduce((total, row) => total + (row.cents ?? 0), 0);
/** 表单和 CI 共用结构检查；即使绕过后台直接编辑 JSON，也须符合相同模型。 */
export function validateFields(fields, data, prefix = '') {
  for (const f of fields) {
    const v = data[f.name],
      label = `${prefix}${f.label || f.name}`;
    if (f.widget === 'hidden') continue;
    if (v == null || v === '') {
      requireValue(f.required === false, `${label} 不能为空`);
      continue;
    }
    if (['string', 'text', 'image', 'datetime'].includes(f.widget)) {
      requireValue(typeof v === 'string', `${label} 必须是文字`);
      if (f.required !== false) requireValue(v.trim(), `${label} 不能为空白文字`);
      if (f.pattern) requireValue(new RegExp(f.pattern[0]).test(v), `${label}：${f.pattern[1]}`);
      if (f.widget === 'datetime') requireValue(realDate(v), `${label} 日期无效`);
    }
    if (f.widget === 'number') {
      requireValue(typeof v === 'number' && Number.isFinite(v), `${label} 必须是数字`);
      if (f.value_type === 'int') requireValue(Number.isSafeInteger(v), `${label} 必须是整数`);
      if (f.min != null) requireValue(v >= f.min, `${label} 不能小于 ${f.min}`);
      if (f.max != null) requireValue(v <= f.max, `${label} 不能大于 ${f.max}`);
    }
    if (f.widget === 'boolean') requireValue(typeof v === 'boolean', `${label} 必须是开关值`);
    if (f.widget === 'select')
      requireValue(
        f.options.some((o) => (o.value ?? o) === v),
        `${label} 选项无效`,
      );
    if (['list', 'money-rows', 'training-records'].includes(f.widget)) {
      requireValue(Array.isArray(v), `${label} 必须是列表`);
      if (f.fields)
        v.forEach((row, i) => validateFields(f.fields, row, `${label}第 ${i + 1} 项：`));
      if (f.field)
        v.forEach((value, i) =>
          validateFields([f.field], { [f.field.name]: value }, `${label}第 ${i + 1} 项：`),
        );
    }
    if (f.widget === 'image' || /url$/i.test(f.name)) {
      // 接受站内绝对路径、http(s) 链接，以及上传过程中的临时图片。
      requireValue(
        typeof v === 'string' &&
          (/^https?:\/\/[^\s]+$/i.test(v) ||
            /^\/(?!\/)[^\s]*$/.test(v) ||
            (f.widget === 'image' && v.startsWith('blob:'))),
        `${label} 请使用有效的网址或站内图片路径`,
      );
    }
  }
}
export function normalizeEntry(collection, name, input) {
  const d = structuredClone(input);
  if (collection === 'finance') {
    d.source ||= '';
    for (const key of ['income', 'expense']) {
      d[key] ??= [];
      d[key] = d[key].filter((row) => row.label?.trim() || row.cents != null || row.note?.trim());
      for (const row of d[key]) {
        requireValue(row.label?.trim(), '收支项目需要填写名称');
        requireValue(
          row.cents == null || (Number.isSafeInteger(row.cents) && row.cents >= 0),
          '收支金额须为非负金额，最多两位小数',
        );
      }
    }
    d.reportedIncome = sum(d.income);
    d.reportedExpense = sum(d.expense);
    d.reportedBalance = d.reportedIncome - d.reportedExpense;
    requireValue(
      [d.reportedIncome, d.reportedExpense, d.reportedBalance].every(Number.isSafeInteger),
      '金额合计超出支持范围',
    );
    d.quarters = (d.quarters ?? []).map((q, i) => {
      q.income ??= null;
      q.expense ??= null;
      requireValue(
        (q.income === null || (Number.isSafeInteger(q.income) && q.income >= 0)) &&
          (q.expense === null || (Number.isSafeInteger(q.expense) && q.expense >= 0)),
        '季度收入和支出须为非负金额',
      );
      return {
        ...q,
        label: q.label || `第 ${i + 1} 季度`,
        period: q.period || '',
        balance: q.income === null || q.expense === null ? null : q.income - q.expense,
      };
    });
    if (
      d.quarters.length &&
      d.quarters.every((q) => q.income !== null && q.expense !== null) &&
      (sum(d.quarters.map((q) => ({ cents: q.income }))) !== d.reportedIncome ||
        sum(d.quarters.map((q) => ({ cents: q.expense }))) !== d.reportedExpense)
    )
      requireValue(d.note?.trim(), '季度合计与分类合计不一致，请保留原始记录并填写差异说明');
  }
  if (collection === 'matches') {
    requireValue(realDate(d.date), '比赛日期无效');
    d.time ||= '';
    d.home ||= '一起踢 FC';
    d.competition ||= '比赛';
    d.venue ||= '场地待确认';
    d.status ||= 'planned';
    d.note ??= '';
    d.videos ??= [];
    d.recordOnly ??= false;
    d.score = d.score?.trim() || null;
    if (d.additionalTeams?.length) {
      requireValue(!d.score, '多队赛果请按实际对阵逐场录入');
      d.recordOnly = true;
    }
    d.outcome = null;
    if (d.score) {
      requireValue(d.status === 'completed', '请将比赛状态设为已完成后填写比分');
      if (d.recordOnly) d.outcome = '记录';
      else {
        const m = d.score.match(/^(\d+)\s*:\s*(\d+)$/);
        requireValue(m, '比分格式为 主队 : 客队，例如 2 : 1');
        d.score = `${Number(m[1])} : ${Number(m[2])}`;
        const difference = (+m[1] - +m[2]) * (d.ourSide === 'away' ? -1 : 1);
        d.outcome = difference > 0 ? '胜' : difference < 0 ? '负' : '平';
      }
    }
    if (d.status === 'completed')
      requireValue(d.score, '已完成比赛需要填写比分；未知请选历史结果待补录');
  }
  if (collection === 'players') {
    d.order ??= 999;
    d.visible ??= true;
    d.featured ??= false;
    for (const k of ['english', 'number']) d[k] ??= '';
    for (const k of ['image', 'url']) d[k] = d[k] || null;
  }
  if (name === 'club') {
    requireValue(d.camps?.length, '至少保留一个训练营');
    const ids = new Set();
    for (const camp of d.camps) {
      requireValue(!ids.has(camp.id), '训练营编号不能重复');
      ids.add(camp.id);
      camp.weekday = Number(camp.weekday);
      requireValue(
        Number.isInteger(camp.weekday) && camp.weekday >= 0 && camp.weekday <= 6,
        '训练日必须是有效星期',
      );
      camp.frequency = `每周周${'日一二三四五六'[camp.weekday]}`;
    }
  }
  if (collection === 'seasons') {
    requireValue(Number.isInteger(d.year) && d.year >= 2026, '年份须为 2026 或以后');
    d.recordsComplete ??= false;
    d.recurringEffectiveFrom ||= `${d.year}-01-01`;
    requireValue(
      realDate(d.recurringEffectiveFrom) && d.recurringEffectiveFrom.startsWith(`${d.year}-`),
      '常规计划生效日期须在当前年份内',
    );
    d.completed ??= [];
    d.confirmedPlans ??= [];
    d.cancelledDates ??= [];
    const ids = new Set();
    const dates = new Set();
    for (const [key, status] of [
      ['completed', 'recorded'],
      ['confirmedPlans', 'confirmed'],
    ])
      for (const e of d[key]) {
        requireValue(e.id && !ids.has(e.id), '活动编号必须唯一');
        ids.add(e.id);
        requireValue(realDate(e.date) && e.date.startsWith(`${d.year}-`), '活动日期须在当前年份内');
        e.title = e.title?.trim() || (e.kind === 'match' ? '比赛' : '训练');
        requireValue(['training', 'match'].includes(e.kind || 'training'), '活动类型无效');
        requireValue(
          !e.camp || /^[\w-]+$/.test(e.camp),
          '训练营编号格式不正确，例如 xili 或 bantian',
        );
        const key = `${e.date}:${e.camp}:${e.kind || 'training'}`;
        requireValue(
          !dates.has(key),
          '同一日期、训练营及类型的活动不能重复；完成训练时请移除对应确认计划',
        );
        dates.add(key);
        e.status = status;
        e.kind ??= 'training';
      }
    for (const key of d.cancelledDates)
      requireValue(
        /^\d{4}-\d{2}-\d{2}:[\w-]+$/.test(key) &&
          realDate(key.slice(0, 10)) &&
          key.startsWith(`${d.year}-`),
        '排除计划格式为 日期:训练营编号，且须在当前年份内',
      );
    d.completedSessions = d.completedSessions === '' ? null : (d.completedSessions ?? null);
    if (d.recordsComplete)
      d.completedSessions = d.completed.filter((e) => e.kind === 'training').length;
    requireValue(
      d.completedSessions === null ||
        (Number.isInteger(d.completedSessions) &&
          d.completedSessions >= d.completed.filter((e) => e.kind === 'training').length),
      '已核实总次数不能小于明细中的训练场数',
    );
    d.recordsCompleteThrough = d.recordsCompleteThrough || null;
    if (d.recordsCompleteThrough)
      requireValue(realDate(d.recordsCompleteThrough), '统计截止日无效');
  }
  return d;
}
/** CMS 与手写 Markdown 共用：正文承载说明，不再另存一份 note 字段。 */
export function normalizeDocument(collection, name, input) {
  input = calendarDates(input);
  const hasBody = ['seasons', 'matches', 'finance'].includes(collection);
  const data = normalizeEntry(
    collection,
    name,
    hasBody ? { ...input, note: input.body || '' } : input,
  );
  if (['players', 'matches'].includes(collection))
    requireValue(typeof data.id === 'string' && /^[\w-]+$/.test(data.id), '缺少有效的固定编号');
  if (hasBody) {
    data.body = data.note || '';
    delete data.note;
  }
  return data;
}
/** 仅批量生成 confirmed 计划；完成记录绝不由每周规则推测。 */
export function generatePlans({ from, to, weekday, camp, title, time, venue }, existing = []) {
  requireValue(realDate(from) && realDate(to) && from <= to, '请填写有效的开始和结束日期');
  requireValue(from.slice(0, 4) === to.slice(0, 4), '批量计划须在同一年内');
  requireValue(
    Number.isInteger(Number(weekday)) && Number(weekday) >= 0 && Number(weekday) <= 6,
    '请选择有效星期',
  );
  requireValue(/^[\w-]+$/.test(camp), '请填写训练营编号，例如 xili 或 bantian');
  const entries = [...existing],
    keys = new Set(entries.map((e) => `${e.date}:${e.camp}`));
  for (
    let t = Date.parse(`${from}T12:00:00Z`), end = Date.parse(`${to}T12:00:00Z`);
    t <= end;
    t += 86400000
  ) {
    const day = new Date(t),
      date = day.toISOString().slice(0, 10),
      key = `${date}:${camp}`;
    if (day.getUTCDay() !== Number(weekday) || keys.has(key)) continue;
    entries.push({
      id: `${date}-${camp}`,
      date,
      kind: 'training',
      status: 'confirmed',
      title: title || '训练',
      camp,
      time,
      venue,
    });
    keys.add(key);
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}
