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
    summary: '实时统计非空白字符、行数、代码块数量与预计阅读时间，并带安全即时预览。',
    tag: '写作辅助',
    tone: 'life',
    component: lazy(() => import('./MarkdownStatsTool')),
  },
  {
    key: 'json-format',
    title: 'JSON 格式化与键名排序',
    summary: '一键格式化、压缩单行、递归键名排序与语法错误提示，平时调接口顺手好用。',
    tag: '数据格式',
    tone: 'explore',
    component: lazy(() => import('./JsonYamlTool')),
  },
  {
    key: 'bitwise',
    title: '进制与位运算可视化器',
    summary: '完整支持 8/16/32 位无符号与补码二进制点按翻转、移位与多进制即时载入。',
    tag: '进制计算',
    tone: 'explore',
    component: lazy(() => import('./BitwiseTool')),
  },
  {
    key: 'quaternion',
    title: '四元数 ↔ 欧拉角双向换算',
    summary: '支持角度/弧度自动换算、ZYX 欧拉角与 (x, y, z, w) 四元数实时双向反算及归一化。',
    tag: '三维旋转',
    tone: 'explore',
    component: lazy(() => import('./QuaternionTool')),
  },
  {
    key: 'exif-frame',
    title: '极简白边相框生成器',
    summary: '纯浏览器 Canvas 本地加白边与参数铭牌导出，照片不上传服务器，零隐私泄露。',
    tag: '图像排版',
    tone: 'life',
    component: lazy(() => import('./ExifFrameTool')),
  },
];
