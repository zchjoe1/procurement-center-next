/**
 * 标准识别模板（材料 → 化学成分/粒度列序）。
 *
 * 数据已拆到 ./standards-templates.json（2026-12-21；原 1730 行 TS 常量）。
 * ⛔ 放 lib/ 而不是 data/：data/ 被 .gitignore 与 .dockerignore 的 data 通配规则排除，
 *    CI 与生产镜像会缺文件导致模板对齐静默退化（不重排列序、不补缺列占位）。
 *    静态 JSON 直接进 bundle，本地/CI/生产零差异。
 */
import templates from "./standards-templates.json"

export type StdTemplate = { chem_cols?: string[]; particle_cols?: string[] }

export const STD_TEMPLATES: Record<string, StdTemplate> = templates
