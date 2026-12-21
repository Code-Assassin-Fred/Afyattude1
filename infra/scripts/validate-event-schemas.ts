import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

export interface SchemaValidationResult {
  file: string;
  valid: boolean;
  error?: string;
}

export function validateEventSchemas(eventsDir = path.join(REPO_ROOT, 'contracts', 'events')): SchemaValidationResult[] {
  if (!fs.existsSync(eventsDir)) {
    throw new Error(`Events directory not found: ${eventsDir}`);
  }

  const files = fs
    .readdirSync(eventsDir)
    .filter((f) => f.endsWith('.schema.json'))
    .sort();

  if (files.length === 0) {
    throw new Error(`No *.schema.json files found in ${eventsDir}`);
  }

  const ajv = new Ajv({
    allErrors: true,
    strict: true,
  });
  addFormats(ajv);

  const results: SchemaValidationResult[] = [];

  for (const file of files) {
    const fullPath = path.join(eventsDir, file);
    try {
      const raw = fs.readFileSync(fullPath, 'utf8');
      const schema = JSON.parse(raw) as Record<string, unknown>;

      // Validate that Ajv compiles the JSON Schema cleanly
      ajv.compile(schema);

      // Verify expected Afyattude event envelope structure
      const expectedEventType = file.replace(/\.schema\.json$/, '');
      const properties = schema.properties as Record<string, Record<string, unknown>> | undefined;
      const actualConst = properties?.event_type?.const;
      if (actualConst !== expectedEventType) {
        throw new Error(
          `Expected properties.event_type.const to equal "${expectedEventType}", got "${String(actualConst)}"`
        );
      }

      results.push({ file, valid: true });
    } catch (err) {
      results.push({
        file,
        valid: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const results = validateEventSchemas();
  let hasError = false;
  for (const res of results) {
    if (res.valid) {
      console.log(`PASS  contracts/events/${res.file}`);
    } else {
      hasError = true;
      console.error(`FAIL  contracts/events/${res.file}: ${res.error}`);
    }
  }
  console.log(`\nValidated ${results.length} event schema(s).`);
  if (hasError) {
    process.exit(1);
  }
}
