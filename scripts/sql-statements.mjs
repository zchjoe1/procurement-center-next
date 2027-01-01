/**
 * Prisma 差分 SQL 拆分器：PrismaClient 的 $executeRawUnsafe 对多语句只会执行第一条，
 * 因此 align-schema 必须逐条执行；这里处理注释与引号内的分号，避免误切。
 */
function isOnlyComments(statement) {
  const withoutBlockComments = statement.replace(/\/\*[\s\S]*?\*\//g, "")
  const withoutLineComments = withoutBlockComments.replace(/^\s*--.*$/gm, "")
  return withoutLineComments.trim().length === 0
}

export function splitSqlStatements(sql) {
  const statements = []
  let current = ""
  let state = "normal"
  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index]
    const next = sql[index + 1]

    if (state === "lineComment") {
      current += char
      if (char === "\n") state = "normal"
      continue
    }
    if (state === "blockComment") {
      current += char
      if (char === "*" && next === "/") {
        current += next
        index += 1
        state = "normal"
      }
      continue
    }
    if (
      state === "singleQuote" ||
      state === "doubleQuote" ||
      state === "backtick"
    ) {
      const quote =
        state === "singleQuote" ? "'" : state === "doubleQuote" ? '"' : "`"
      current += char
      if (char === quote) {
        if (next === quote) {
          current += next
          index += 1
        } else {
          state = "normal"
        }
      }
      continue
    }

    if (char === "-" && next === "-") {
      current += char + next
      index += 1
      state = "lineComment"
      continue
    }
    if (char === "/" && next === "*") {
      current += char + next
      index += 1
      state = "blockComment"
      continue
    }
    if (char === "'") {
      current += char
      state = "singleQuote"
      continue
    }
    if (char === '"') {
      current += char
      state = "doubleQuote"
      continue
    }
    if (char === "`") {
      current += char
      state = "backtick"
      continue
    }
    if (char === ";") {
      if (!isOnlyComments(current)) statements.push(current.trim())
      current = ""
      continue
    }
    current += char
  }
  if (!isOnlyComments(current)) statements.push(current.trim())
  return statements
}
