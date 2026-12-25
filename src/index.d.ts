export type Platform = 'windows' | 'macos';
export interface Options {
  platform?: Platform | 'all';
  maxPath?: number;
}
export interface Source {
  cwd?: string;
  ref?: string;
  staged?: boolean;
}
export interface Snapshot {
  paths: string[];
  /** Full path bytes in hex for names which cannot be decoded as UTF-8. */
  invalid: string[];
}
export type Rule =
  | 'case-collision' | 'unicode-collision' | 'path-type-conflict'
  | 'windows-reserved' | 'windows-character' | 'windows-trailing'
  | 'windows-component-length' | 'windows-path-length' | 'invalid-utf8';
export interface Finding {
  rule: Rule;
  severity: 'error' | 'warning';
  platforms: Platform[];
  paths: string[];
  message: string;
}
export interface Report {
  schemaVersion: 1;
  source: string;
  base: string | null;
  platform: Platform | 'all';
  maxPath: number;
  summary: { paths: number; errors: number; warnings: number; existing: number };
  findings: Finding[];
}
export function analyzePaths(paths: Iterable<string>, options?: Options): Finding[];
export function readGitPaths(options?: Source): Promise<Snapshot>;
export function compareSnapshots(target: Snapshot, baseline?: Snapshot | null,
  options?: Options & { source?: string; base?: string | null }): Report;
export function scanRepository(options?: Options & Source & { base?: string | null }): Promise<Report>;
