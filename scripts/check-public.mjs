import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// A guardrail for common mistakes. Review the full diff and packed files before release.
const restricted = [
  ['private key', /-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----/],
  [
    'access key',
    /\b(?:gh[pousr]_|github_pat_|npm_|ph[cx]_|sk-(?:proj-|live_)?|xox[baprs]-)[a-zA-Z0-9_-]{16,}/,
  ],
  ['cloud key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['signed token', /\beyJ[\w-]{10,}\.[\w-]{8,}\.[\w-]{8,}/],
  ['embedded credentials', /:\/\/[^\s/@"']+:[^\s/@"']+@/],
  [
    'literal credential',
    /\b(?:access[_-]?token|api[_-]?key|password|client[_-]?secret|_authToken)["']?\s*[:=]\s*["'][a-z0-9_./+=-]{12,}["']/i,
  ],
  ['private path', /(?:\/Users\/|\/home\/|\/workspace\/|[A-Za-z]:\\Users\\)[\w.-]+\//],
]
export function verifyText(path, source) {
  if (
    /(^|\/)(\.env(?:\..*)?|\.npmrc|\.dev\.vars.*|\.git-credentials|.*\.(?:p12|pfx|pem|key|db|sqlite|tgz|zip|map))$/i.test(
      path,
    )
  )
    throw Error('Unexpected distribution file ' + path)
  if (source.includes('\0')) throw Error('Unexpected binary file ' + path)
  for (const [kind, pattern] of restricted)
    if (pattern.test(source)) throw Error('Possible ' + kind + ' in ' + path + '. Review locally.')
}

function sources() {
  try {
    return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\0')
      .filter(Boolean)
  } catch {
    // Source archives may have no .git directory.
    return readdirSync('.', { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => d.parentPath + '/' + d.name)
      .filter((p) => !/(?:^|\/)(?:node_modules|\.git|dist|generated|_site)\//.test(p))
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = sources()
  for (const path of files) {
    if (!lstatSync(path).isFile()) throw Error('Expected a regular file at ' + path)
    verifyText(path, readFileSync(path, 'utf8'))
  }
  console.log(
    'Checked ' + files.length + ' source files for sensitive paths and common credential formats.',
  )
}
