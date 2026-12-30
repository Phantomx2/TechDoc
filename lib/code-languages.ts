export type CodeLanguage = {
  value: string;
  label: string;
};

/** Languages available for code blocks in the editor and syntax highlighter. */
export const CODE_LANGUAGES: CodeLanguage[] = [
  { value: "plaintext", label: "Plain text" },
  { value: "cpp", label: "C++" },
  { value: "csharp", label: "C#" },
  { value: "hlsl", label: "HLSL" },
  { value: "python", label: "Python" },
  { value: "vex", label: "VEX" },
  { value: "glsl", label: "GLSL" },
  { value: "markdown", label: "Markdown" },
  { value: "bash", label: "Bash" },
  { value: "json", label: "JSON" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "sql", label: "SQL" },
];

const ALIASES: Record<string, string> = {
  "c++": "cpp",
  cc: "cpp",
  cxx: "cpp",
  "c#": "csharp",
  cs: "csharp",
  "c-sharp": "csharp",
  py: "python",
  python3: "python",
  vfl: "vex",
  houdini: "vex",
  fx: "hlsl",
  shader: "hlsl",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  js: "javascript",
  jsx: "javascript",
  node: "javascript",
  ts: "typescript",
  tsx: "typescript",
  md: "markdown",
  text: "plaintext",
  txt: "plaintext",
  plain: "plaintext",
  glsl: "glsl",
  hlsl: "hlsl",
};

const LABELS: Record<string, string> = Object.fromEntries(
  CODE_LANGUAGES.map((language) => [language.value, language.label])
);

/** Resolve fence tags / aliases (c++, c#, py, js, …) to a registered language id. */
export function normalizeCodeLanguage(value: string | null | undefined): string {
  const raw = (value || "").trim().toLowerCase();
  if (!raw) return "plaintext";
  const mapped = ALIASES[raw] || raw;
  return LABELS[mapped] ? mapped : "plaintext";
}

export function languageLabel(value: string | null | undefined): string {
  const normalized = normalizeCodeLanguage(value);
  return LABELS[normalized] || "Plain text";
}

export function isKnownLanguage(value: string | null | undefined): boolean {
  return Boolean(value && LABELS[normalizeCodeLanguage(value)]);
}
