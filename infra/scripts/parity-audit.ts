import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANONICAL_ACTION_IDS } from '../../packages/shared-types/src/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', '.turbo', '.expo', 'coverage']);

export interface ActionReference {
  file: string;
  line: number;
  actionId: string;
}

export interface ParityAuditResult {
  scannedFiles: number;
  referencesFound: number;
  registeredCount: number;
  violations: ActionReference[];
}

/**
 * Extracts `data-action="..."` and `actionId: "..."` references from source text.
 */
export function extractActionReferences(content: string, filePath: string): ActionReference[] {
  const refs: ActionReference[] = [];
  const lines = content.split(/\r?\n/);

  const patterns = [
    /data-action\s*=\s*["']([a-z0-9_]+\.[a-z0-9_]+)["']/g,
    /data-action\s*=\s*\{\s*["']([a-z0-9_]+\.[a-z0-9_]+)["']\s*\}/g,
    /\bactionId\s*[:=]\s*["']([a-z0-9_]+\.[a-z0-9_]+)["']/g,
    /\bactionId\s*=\s*\{\s*["']([a-z0-9_]+\.[a-z0-9_]+)["']\s*\}/g,
  ];

  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i] ?? '';
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(lineText)) !== null) {
        const actionId = match[1];
        if (actionId) {
          refs.push({
            file: filePath,
            line: i + 1,
            actionId,
          });
        }
      }
    }
  }

  return refs;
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

/**
 * Loads canonical action IDs from core-platform action registry if present,
 * falling back to / unioning with shared-types CANONICAL_ACTION_IDS.
 */
export function collectRegisteredActions(repoRoot = REPO_ROOT): Set<string> {
  const registered = new Set<string>(CANONICAL_ACTION_IDS);

  const coreRegistryCandidates = [
    path.join(repoRoot, 'apps', 'core-platform', 'src', 'modules', 'actions', 'action-registry.ts'),
    path.join(repoRoot, 'apps', 'core-platform', 'src', 'action-registry.ts'),
  ];

  for (const candidate of coreRegistryCandidates) {
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, 'utf8');
      const idRegex = /["']([a-z0-9_]+\.[a-z0-9_]+)["']/g;
      let match: RegExpExecArray | null;
      while ((match = idRegex.exec(content)) !== null) {
        if (match[1]) {
          registered.add(match[1]);
        }
      }
    }
  }

  return registered;
}

export function runParityAudit(options?: {
  repoRoot?: string;
  scanDirs?: string[];
  registeredActions?: Set<string>;
}): ParityAuditResult {
  const repoRoot = options?.repoRoot ?? REPO_ROOT;
  const scanDirs = options?.scanDirs ?? [
    path.join(repoRoot, 'apps', 'web', 'src'),
    path.join(repoRoot, 'apps', 'mobile', 'src'),
  ];
  const registered = options?.registeredActions ?? collectRegisteredActions(repoRoot);

  let scannedFiles = 0;
  const allRefs: ActionReference[] = [];

  for (const dir of scanDirs) {
    const files = walkFiles(dir);
    for (const file of files) {
      scannedFiles += 1;
      const content = fs.readFileSync(file, 'utf8');
      const relPath = path.relative(repoRoot, file) || file;
      allRefs.push(...extractActionReferences(content, relPath));
    }
  }

  const violations = allRefs.filter((ref) => !registered.has(ref.actionId));

  return {
    scannedFiles,
    referencesFound: allRefs.length,
    registeredCount: registered.size,
    violations,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = runParityAudit();
  console.log(
    `Parity audit scanned ${result.scannedFiles} file(s), found ${result.referencesFound} action reference(s) against ${result.registeredCount} registered action(s).`
  );

  if (result.violations.length > 0) {
    console.error('\nFAIL: Unregistered UI action reference(s) detected:');
    for (const v of result.violations) {
      console.error(`  - ${v.file}:${v.line} -> "${v.actionId}"`);
    }
    process.exit(1);
  }

  console.log('PASS: 100% Action Parity verified.');
}
