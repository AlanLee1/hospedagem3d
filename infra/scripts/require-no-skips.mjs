// Fails when a vitest JSON report has skipped tests, or none at all. Usage: node require-no-skips.mjs <report.json>
import { readFileSync } from 'node:fs';

const { numTotalTests, numPassedTests } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (!numTotalTests || numPassedTests !== numTotalTests) {
  console.error(`Testes obrigatórios não executados: ${numPassedTests}/${numTotalTests} passaram (os demais foram pulados ou falharam).`);
  process.exit(1);
}
console.warn(`${numPassedTests}/${numTotalTests} testes executados, nenhum pulado.`);
