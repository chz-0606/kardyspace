import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface BuiltinToolMeta {
  key: string;
  title: string;
  summary: string;
  tag: string;
  tone: 'life' | 'explore';
  component: LazyExoticComponent<ComponentType>;
}

/**
 * 工具铺纯前端微工具注册表
 * - 每个微工具独立动态 import 懒加载，绝不拖累首页体积
 * - 页面打开后零后端 API 依赖，后续随时新增一个文件挂进来即可
 */
export const BUILTIN_TOOLS: BuiltinToolMeta[] = [
  {
    key: 'weekly-review',
    title: '每周三问复盘器',
    summary: '插入三行复盘模板、实时统计非空白字符，本地草稿自动留存并一键导出 Markdown。',
    tag: '日常复盘',
    tone: 'life',
    component: lazy(() => import('./WeeklyReviewTool')),
  },
  {
    key: 'markdown-stats',
    title: 'Markdown 字数与排版快检',
    summary: '实时统计中英文字数、预计阅读分钟数与代码块数量，并带安全即时预览。',
    tag: '写作辅助',
    tone: 'life',
    component: lazy(() => import('./MarkdownStatsTool')),
  },
  {
    key: 'json-format',
    title: 'JSON 格式化与压缩校验',
    summary: '一键美化、压缩、键排序并精准定位语法行号，调接口天天顺手。',
    tag: '软工高频',
    tone: 'explore',
    component: lazy(() => import('./JsonYamlTool')),
  },
  {
    key: 'bitwise',
    title: '进制与位运算可视化器',
    summary: '支持 8/16/32 位无符号与补码二进制格子点按翻转，写单片机寄存器神器。',
    tag: '硬件 · 寄存器',
    tone: 'explore',
    component: lazy(() => import('./BitwiseTool')),
  },
  {
    key: 'quaternion',
    title: '四元数 ↔ 欧拉角 / 弧度换算',
    summary: '遵循 ROS 2 常用 ZYX（Roll-Pitch-Yaw）与 (x, y, z, w) 顺序，写 TF 必备。',
    tag: 'ROS 2 · TF',
    tone: 'explore',
    component: lazy(() => import('./QuaternionTool')),
  },
  {
    key: 'exif-frame',
    title: '极简摄影白边相框生成器',
    summary: '纯浏览器 Canvas 本地加白边与参数铭牌导出，照片不上传服务器，零隐私泄露。',
    tag: '暗房 · 摄影',
    tone: 'life',
    component: lazy(() => import('./ExifFrameTool')),
  },
];
