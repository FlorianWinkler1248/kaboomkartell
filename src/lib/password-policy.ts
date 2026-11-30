/**
 * Password-Policy + Strength-Score (v2.5)
 *
 * Pure JS — KEIN Crypto-Import, damit auch in Client-Components nutzbar
 * (z.B. live Strength-Indicator auf Register/Reset-Page).
 *
 * Server-Side Generator + AES-Verschluesselung leben in `auth-security.ts`
 * (Node-only Crypto-Imports).
 */

export const PASSWORD_POLICY = {
  MIN_LENGTH: 12,
  REQUIRE_LOWERCASE: true,
  REQUIRE_UPPERCASE: true,
  REQUIRE_DIGIT: true,
  REQUIRE_SPECIAL: true,
} as const;

const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?/~`"'\\]/;

/** Was einem Passwort zur Policy fehlt, als Schlüssel im Namensraum passwordField. */
export type PasswordPolicyIssue =
  | 'policyMinLength'
  | 'policyLowercase'
  | 'policyUppercase'
  | 'policyDigit'
  | 'policySpecial';

/**
 * Prüft ein Passwort gegen die Policy und liefert Katalog-Schlüssel statt
 * Text, damit die Oberfläche in der gewählten Sprache antwortet. Leere Liste = OK.
 */
export function passwordPolicyIssues(password: string): PasswordPolicyIssue[] {
  const issues: PasswordPolicyIssue[] = [];
  if (password.length < PASSWORD_POLICY.MIN_LENGTH) issues.push('policyMinLength');
  if (PASSWORD_POLICY.REQUIRE_LOWERCASE && !/[a-z]/.test(password)) issues.push('policyLowercase');
  if (PASSWORD_POLICY.REQUIRE_UPPERCASE && !/[A-Z]/.test(password)) issues.push('policyUppercase');
  if (PASSWORD_POLICY.REQUIRE_DIGIT && !/\d/.test(password)) issues.push('policyDigit');
  if (PASSWORD_POLICY.REQUIRE_SPECIAL && !SPECIAL_CHAR_REGEX.test(password)) issues.push('policySpecial');
  return issues;
}

const ISSUE_TEXT_EN: Record<PasswordPolicyIssue, string> = {
  policyMinLength: `At least ${PASSWORD_POLICY.MIN_LENGTH} characters required.`,
  policyLowercase: 'Add a lowercase letter.',
  policyUppercase: 'Add an uppercase letter.',
  policyDigit: 'Add a digit.',
  policySpecial: 'Add a special character (e.g. !@#$%).',
};

/**
 * Validiert ein Passwort gegen die Policy. Leere Liste = OK.
 * Englische Texte für Server-Antworten; die Oberfläche nutzt passwordPolicyIssues.
 */
export function validatePasswordStrength(password: string): string[] {
  return passwordPolicyIssues(password).map((issue) => ISSUE_TEXT_EN[issue]);
}

/**
 * Strength-Score (0-4) für den Live-Indicator im UI.
 * 0 = leer, 1 = sehr schwach, 2 = schwach, 3 = OK (Policy erfuellt), 4 = stark.
 */
export function passwordStrengthScore(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const errors = validatePasswordStrength(password);
  if (errors.length > 0) {
    if (password.length < 6) return 1;
    return 2;
  }
  if (
    password.length >= 16 &&
    /[a-z].*[a-z]/.test(password) &&
    /[A-Z].*[A-Z]/.test(password)
  ) {
    return 4;
  }
  return 3;
}

/**
 * Lese-freundliche Stufen-Labels (englisch, für Server und Tests). Die
 * Oberfläche nimmt STRENGTH_KEYS und den Namensraum passwordField.
 */
export const STRENGTH_LABELS: readonly string[] = [
  '',
  'Very weak',
  'Weak',
  'OK',
  'Strong',
];

/** Katalog-Schlüssel (passwordField) je Stufe; Stufe 0 zeigt nichts. */
export const STRENGTH_KEYS = [
  null,
  'strengthVeryWeak',
  'strengthWeak',
  'strengthOk',
  'strengthStrong',
] as const;

export const STRENGTH_COLORS: readonly string[] = [
  'transparent',
  '#E63B2E', // rot
  '#E63B2E', // rot
  '#F5D02E', // gelb
  '#3FCF4A', // grün
];
