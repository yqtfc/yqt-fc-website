import { readFileSync } from 'node:fs';
const camps = JSON.parse(readFileSync(new URL('../src/data/club.json', import.meta.url))).camps;
/** 后台只管理高频条目。页面介绍在 Markdown 中直接编辑，不做逐句表单。 */
const text = (name, label, extra = {}) => ({
  name,
  label,
  widget: 'string',
  required: false,
  ...extra,
});
const number = (name, label, extra = {}) => ({
  name,
  label,
  widget: 'number',
  value_type: 'int',
  min: 0,
  required: false,
  ...extra,
});
const flag = (name, label, value = true) => ({
  name,
  label,
  widget: 'boolean',
  required: false,
  default: value,
});
const date = (name, label, extra = {}) => ({
  name,
  label,
  widget: 'datetime',
  date_format: 'YYYY-MM-DD',
  time_format: false,
  format: 'YYYY-MM-DD',
  required: false,
  ...extra,
});
const select = (name, label, options, extra = {}) => ({
  name,
  label,
  widget: 'select',
  required: false,
  options,
  ...extra,
});
const image = (name, label, extra = {}) => ({
  name,
  label,
  widget: 'image',
  required: false,
  ...extra,
});
const money = (name, label) => ({ name, label, widget: 'money', required: false });
const body = (label) => ({ name: 'body', label, widget: 'markdown', required: false });
const calculated = (name) => ({ name, widget: 'hidden', default: 0 });
const id = { name: 'id', label: '记录编号（自动生成）', widget: 'record-id', required: false };
const collection = (name, label, fields, extra = {}) => ({
  name,
  label,
  label_singular: label,
  folder: `src/content/${name}`,
  format: 'frontmatter',
  extension: 'md',
  create: true,
  delete: false,
  identifier_field: 'id',
  slug: '{{id}}',
  fields,
  ...extra,
});
export const collections = [
  collection(
    'seasons',
    '训练日历',
    [
      number('year', '年份', { min: 2026, max: 2100, required: true }),
      flag('recordsComplete', '已录入完整记录，可按明细自动统计', false),
      number('completedSessions', '已核实训练总次数', {
        required: false,
        hint: '记录不完整时可填写已核实总数；未知请留空，不能填 0。',
      }),
      date('recordsCompleteThrough', '记录核实截止日', { required: false }),
      date('recurringEffectiveFrom', '每周常规计划开始日期'),
      {
        name: 'completed',
        label: '已完成活动',
        widget: 'training-records',
        camps,
        record_status: 'recorded',
        required: false,
        default: [],
      },
      {
        name: 'confirmedPlans',
        label: '已确认训练计划',
        widget: 'training-records',
        camps,
        record_status: 'confirmed',
        required: false,
        default: [],
      },
      {
        name: 'cancelledDates',
        label: '排除的常规计划',
        widget: 'list',
        field: text('value', '日期:训练营编号'),
        required: false,
        hint: '例如 2026-11-05:bantian；改期时排除原日期，并增加新的确认计划。',
      },
      body('对外说明'),
    ],
    { identifier_field: 'year', slug: '{{year}}', summary: '{{year}} 年训练记录与计划' },
  ),
  collection(
    'matches',
    '比赛赛程',
    [
      id,
      date('date', '比赛日期', { required: true }),
      text('time', '开球时间'),
      text('competition', '赛事名称'),
      text('home', '主队', { default: '一起踢 FC' }),
      text('away', '对手名称', { required: true }),
      {
        name: 'additionalTeams',
        label: '多队赛的其他参赛队',
        widget: 'list',
        required: false,
        field: text('team', '队名', { required: true }),
      },
      text('venue', '比赛地点'),
      select(
        'ourSide',
        '一起踢是哪一方',
        [
          { label: '主队', value: 'home' },
          { label: '客队', value: 'away' },
        ],
        { default: 'home', required: false },
      ),
      select(
        'status',
        '状态',
        [
          { label: '已确认计划', value: 'planned' },
          { label: '已完成', value: 'completed' },
          { label: '已取消', value: 'cancelled' },
          { label: '已延期', value: 'postponed' },
          { label: '待确认', value: 'tentative' },
          { label: '历史结果待补录', value: 'missing-result' },
        ],
        { default: 'planned' },
      ),
      flag('recordOnly', '内部对抗或特殊比分，仅保留原记录', false),
      text('score', '比分', {
        required: false,
        hint: '通常为 主队 : 客队，例如 2 : 1。特殊比分打开上方开关，保留原始写法，不自动判胜负。',
      }),
      { name: 'outcome', widget: 'hidden', default: null },
      {
        name: 'videos',
        label: '比赛视频',
        widget: 'list',
        fields: [text('url', '视频链接')],
        required: false,
      },
      body('进球记录与比赛说明'),
    ],
    { summary: '{{date}} · {{home}} vs {{away}}', sortable_fields: ['date', 'competition'] },
  ),
  collection(
    'finance',
    '财务公开',
    [
      number('year', '报告年份', { min: 2000, max: 2100, required: true }),
      image('source', '原始财报图片'),
      {
        name: 'income',
        label: '收入分类（人民币 / 元）',
        widget: 'money-rows',
        required: false,
        default: [],
      },
      {
        name: 'expense',
        label: '支出分类（人民币 / 元）',
        widget: 'money-rows',
        required: false,
        default: [],
      },
      calculated('reportedIncome'),
      calculated('reportedExpense'),
      calculated('reportedBalance'),
      {
        name: 'quarters',
        label: '季度收支',
        widget: 'list',
        required: false,
        fields: [
          text('label', '季度名称'),
          text('period', '统计区间'),
          money('income', '季度收入（元）'),
          money('expense', '季度支出（元）'),
          calculated('balance'),
        ],
      },
      {
        ...body('原始数据与差异说明'),
        hint: '分类与季度金额不同须说明差异；保存时只自动计算合计，保留原始口径。',
      },
    ],
    {
      identifier_field: 'year',
      slug: '{{year}}',
      summary: '{{year}} 年财务报告',
      sortable_fields: ['year'],
    },
  ),
  collection(
    'players',
    '球队成员',
    [
      id,
      text('name', '姓名', { required: true }),
      text('english', '英文名', { required: false }),
      text('number', '球衣号码', { required: false }),
      image('image', '人物照片', { required: false }),
      text('url', '个人主页', { required: false }),
      number('order', '展示顺序'),
      flag('visible', '在网站展示'),
      flag('featured', '首页推荐', false),
    ],
    {
      identifier_field: 'name',
      summary: '{{number}} · {{name}}',
      sortable_fields: ['order', 'name'],
    },
  ),
];
export function createConfig({
  repo = '',
  branch = 'main',
  auth = '',
  siteUrl = '',
  demo = false,
} = {}) {
  return {
    load_config_file: false,
    ...(siteUrl ? { site_url: siteUrl, display_url: siteUrl } : {}),
    logo: { src: '/brand/logo-color.svg' },
    backend: demo
      ? { name: 'test-repo' }
      : {
          name: 'github',
          repo: repo || 'local/yqt-fc',
          branch,
          ...(auth ? { base_url: auth, auth_endpoint: 'auth' } : {}),
          prompt_commit_messages: true,
        },
    publish_mode: demo
      ? 'simple'
      : {
          type: 'editorial_workflow',
          stages: ['draft', 'pending_publish'],
          direct_publish: true,
          allow_incomplete_drafts: false,
        },
    media_folder: 'public/media',
    public_folder: '/media',
    media_libraries: { default: { config: { max_file_size: 15000000 } } },
    collections,
  };
}
