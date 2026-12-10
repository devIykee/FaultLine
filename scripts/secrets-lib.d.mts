export const SECRET_NAMES: string[];
export function parseEnvFile(path: string): Record<string, string>;
export function secretValues(root?: string): Map<string, string>;
export function findings(text: string, secrets: Map<string, string>): string[];
