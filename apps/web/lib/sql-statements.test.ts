// @vitest-environment node
import { describe, expect, it } from "vitest"

import { splitSqlStatements } from "../../../scripts/sql-statements.mjs"

describe("align-schema 差分 SQL 拆分", () => {
  it("按分号拆分多条 DDL，并保留引号字符串里的分号", () => {
    const statements = splitSqlStatements(
      `CREATE TABLE "a" ("id" INTEGER, "note" TEXT DEFAULT 'x;y');
      INSERT INTO "a" ("note") VALUES ('it''s;ok');
      PRAGMA foreign_keys=ON;`
    )
    expect(statements).toHaveLength(3)
    expect(statements[0]).toContain("CREATE TABLE")
    expect(statements[0]).toContain("'x;y'")
    expect(statements[1]).toContain("'it''s;ok'")
    expect(statements[2]).toBe("PRAGMA foreign_keys=ON")
  })

  it("忽略行注释与块注释里的分号和空语句", () => {
    const statements = splitSqlStatements(`
      -- 头部说明; 不是语句
      /* 块注释; 也不是语句 */
      CREATE TABLE "a" ("id" INTEGER); -- 行尾注释
      -- 空迁移
    `)
    expect(statements).toHaveLength(1)
    expect(statements[0].trim()).toContain('CREATE TABLE "a"')
  })

  it("空迁移（只有注释）返回空数组", () => {
    expect(splitSqlStatements("-- This is an empty migration.\n")).toEqual([])
    expect(splitSqlStatements("")).toEqual([])
  })
})
