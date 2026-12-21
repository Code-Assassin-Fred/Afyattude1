import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.scss']);
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', '.turbo', '.expo', 'coverage']);

export interface OpacityViolation {
  file: string;
  line: number;
  rule: 'tailwind-bg-slash-opacity' | 'tailwind-bg-opacity' | 'backdrop-blur' | 'translucent-rgba-hsla';
  match: string;
}

export interface OpacityAuditResult {
  scannedFiles: number;
  scannedPaths: string[];
  violations: OpacityViolation[];
}

const TAILWIND_BG_SLASH_RE = /\bbg-(?:\[[^\]]+\]|[a-zA-Z]+(?:-[a-zA-Z0-9]+)*)\/(?:\d{1,3}|\[[^\]]+\])/g;
const TAILWIND_BG_OPACITY_RE = /\bbg-opacity-(?:\d{1,3}|\[[^\]]+\])/g;
const BACKDROP_BLUR_RE = /\bbackdrop-blur(?:-[a-zA-Z0-9[\].]+)?\b/g;
const TRANSLUCENT_RGBA_HSLA_RE = /\b(?:rgba|hsla)\(\s*[^,)]+\s*,\s*[^,)]+\s*,\s*[^,)]+\s*,\s*(?:0(?:\.\d+)?|\.\d+)\s*\)/gi;
const LOCAL_BG_PREFIX_RE = /(?:background(?:-color|Color)?\s*[:=]\s*['"`]?[^;'"`\n]*$|bg-\[[^\]]*$)/i;

/**
 * Replaces JS/TS/CSS comments with spaces (preserving line breaks and line numbers)
 * so documentation comments describing forbidden patterns do not trigger false positives.
 */
function stripCommentsPreservingLines(content: string): string {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\r\n]/g, ' '))
    .replace(/(^|[^\S\r\n])\/\/[^\r\n]*/g, (_match, prefix: string) => prefix);
}

/**
 * Scans source text for forbidden partially transparent backgrounds, bg-opacity-*,
 * backdrop-blur-*, and translucent rgba/hsla background values.
 */
export function scanContentForOpacityViolations(content: string, filePath: string): OpacityViolation[] {
  const violations: OpacityViolation[] = [];
  const sanitized = stripCommentsPreservingLines(content);
  const lines = sanitized.split(/\r?\n/);
  const isTokensFile = filePath.replace(/\\/g, '/').includes('packages/ui-tokens/');

  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i] ?? '';
    const lineNum = i + 1;

    // 1. Tailwind bg-<color>/<opacity>
    TAILWIND_BG_SLASH_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TAILWIND_BG_SLASH_RE.exec(lineText)) !== null) {
      violations.push({
        file: filePath,
        line: lineNum,
        rule: 'tailwind-bg-slash-opacity',
        match: match[0],
      });
    }

    // 2. Tailwind bg-opacity-*
    TAILWIND_BG_OPACITY_RE.lastIndex = 0;
    while ((match = TAILWIND_BG_OPACITY_RE.exec(lineText)) !== null) {
      violations.push({
        file: filePath,
        line: lineNum,
        rule: 'tailwind-bg-opacity',
        match: match[0],
      });
    }

    // 3. backdrop-blur-*
    BACKDROP_BLUR_RE.lastIndex = 0;
    while ((match = BACKDROP_BLUR_RE.exec(lineText)) !== null) {
      violations.push({
        file: filePath,
        line: lineNum,
        rule: 'backdrop-blur',
        match: match[0],
      });
    }

    // 4. Translucent rgba(..., 0.<n>) / hsla(..., 0.<n>) on background/bg classes or tokens
    TRANSLUCENT_RGBA_HSLA_RE.lastIndex = 0;
    while ((match = TRANSLUCENT_RGBA_HSLA_RE.exec(lineText)) !== null) {
      const precedingSlice = lineText.slice(Math.max(0, match.index - 64), match.index);
      if (isTokensFile || LOCAL_BG_PREFIX_RE.test(precedingSlice)) {
        violations.push({
          file: filePath,
          line: lineNum,
          rule: 'translucent-rgba-hsla',
          match: match[0],
        });
      }
    }
  }

  return violations;
}

function walkFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const results: string[] = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile() && SCAN_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

export function runOpacityAudit(options?: {
  repoRoot?: string;
  scanDirs?: string[];
}): OpacityAuditResult {
  const repoRoot = options?.repoRoot ?? REPO_ROOT;
  const scanDirs = options?.scanDirs ?? [
    path.join(repoRoot, 'apps', 'web', 'src'),
    path.join(repoRoot, 'apps', 'website', 'src'),
    path.join(repoRoot, 'apps', 'mobile', 'src'),
    path.join(repoRoot, 'packages', 'ui-tokens', 'src'),
  ];

  let scannedFiles = 0;
  const scannedPaths: string[] = [];
  const violations: OpacityViolation[] = [];

  for (const dir of scanDirs) {
    const files = walkFiles(dir);
    for (const file of files) {
      scannedFiles += 1;
      const content = fs.readFileSync(file, 'utf8');
      const relPath = path.relative(repoRoot, file) || file;
      scannedPaths.push(relPath.replace(/\\/g, '/'));
      violations.push(...scanContentForOpacityViolations(content, relPath));
    }
  }

  return { scannedFiles, scannedPaths, violations };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = runOpacityAudit();
  console.log(`UI opacity audit scanned ${result.scannedFiles} file(s).`);

  if (result.violations.length > 0) {
    console.error('\nFAIL: Partially transparent background violation(s) detected:');
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} [${v.rule}] -> ${v.match}`);
    }
    process.exit(1);
  }

  console.log('PASS: Zero partially transparent background violations found.');
}
