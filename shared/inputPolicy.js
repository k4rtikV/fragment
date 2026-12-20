// Shared pure validation policy: the server is authoritative; the browser
// runs the same checks for immediate, consistent feedback.
export const maxPostLength = 1000;
export const maxCommentLength = 500;
export const maxImageBytes = 3 * 1024 * 1024;
export const maxImagePixels = 24_000_000;
export const maxImageDimension = 12_000;
export const minSignupPasswordLength = 15;
export const maxPasswordBytes = 256;

const illFormedUnicode = /[\uD800-\uDFFF]/u;
const invisible = /[\s\p{Default_Ignorable_Code_Point}\p{M}]/gu;
const unsafeText =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/u;

export function hasVisibleContent(value) {
  return Boolean(value.replace(invisible, ''));
}

export function textIssue(value, maxLength, { allowEmpty = false } = {}) {
  if (value.length > maxLength)
    return `Use at most ${maxLength.toLocaleString('en-US')} characters.`;
  if (illFormedUnicode.test(value) || unsafeText.test(value)) {
    return 'Remove unsupported or hidden control characters.';
  }
  const trimmed = value.trim();
  if (!trimmed && allowEmpty) return null;
  if (!hasVisibleContent(trimmed)) return 'Enter visible text.';
  return null;
}

// Deliberately small English policy: avoid broad substring matching of ambiguous
// roots. Names such as Scunthorpe, Dickinson and Assassin must remain valid.
const blockedWords = new Set([
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'faggot',
  'faggots',
  'fag',
  'chink',
  'kike',
  'spic',
  'tranny',
  'retard',
  'retards',
  'retarded',
  'fuck',
  'fucks',
  'fucker',
  'fuckers',
  'fucking',
  'fuckboy',
  'motherfucker',
  'motherfuckers',
  'shit',
  'shits',
  'shitty',
  'shithead',
  'bullshit',
  'bitch',
  'bitches',
  'cunt',
  'cunts',
  'asshole',
  'assholes',
  'bastard',
  'bastards',
  'dickhead',
  'dickheads',
]);
const severeFragments = ['nigger', 'nigga', 'faggot', 'motherfucker', 'retard', 'fuck'];
const substitutions = {
  0: 'o',
  1: 'i',
  3: 'e',
  4: 'a',
  5: 's',
  7: 't',
  8: 'b',
  9: 'g',
  '@': 'a',
  $: 's',
  '!': 'i',
};

function candidateBlocked(value) {
  const withoutAffixes = value.replace(/^\d+|\d+$/g, '');
  return [value, withoutAffixes].some((candidate) => {
    const decoded = candidate.replace(/[01345789@$!]/g, (char) => substitutions[char]);
    return blockedWords.has(decoded) || severeFragments.some((word) => decoded.includes(word));
  });
}

export function prohibitedName(value) {
  const normalized = value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}\p{Default_Ignorable_Code_Point}]/gu, '');
  const tokens = normalized.split(/[^\p{L}\p{N}@$!]+/u).filter(Boolean);
  // Check individual words and short adjacent runs to catch separator evasions
  // without indiscriminately removing all boundaries from legitimate names.
  for (let start = 0; start < tokens.length; start++) {
    let candidate = '';
    for (let end = start; end < Math.min(start + 12, tokens.length); end++) {
      candidate += tokens[end];
      if (candidateBlocked(candidate)) return true;
    }
  }
  return false;
}

export function displayNameIssue(value) {
  if (
    illFormedUnicode.test(value) ||
    /[\p{Cc}\p{Cs}]/u.test(value) ||
    /\p{Cf}/u.test(value.replace(/[\u200C\u200D]/gu, '')) ||
    /[\u2028\u2029]/u.test(value)
  ) {
    return 'Display names cannot contain hidden control characters.';
  }
  if (!hasVisibleContent(value) || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(value)) {
    return 'Enter a visible display name.';
  }
  if (prohibitedName(value)) return 'Choose a respectful display name.';
  return null;
}

export function usernameIssue(value) {
  if (!/[a-z0-9]/i.test(value)) return 'Include at least one letter or number.';
  if (prohibitedName(value)) return 'Choose a respectful username.';
  return null;
}

const weakPasswords = new Set([
  'passwordpassword',
  'password123456789',
  '123456789012345',
  '1234567890123456',
  'qwertyuiopasdfgh',
  'abcdefghijklmnop',
  '111111111111111',
  'letmeinletmeinletmein',
]);

function passwordIssue(value, signup) {
  if (illFormedUnicode.test(value)) return 'Password contains unsupported characters.';
  if (new TextEncoder().encode(value).length > maxPasswordBytes) {
    return 'Password must be no longer than 256 bytes.';
  }
  // Existing passwords are not normalized, trimmed or subject to new signup
  // strength rules. This keeps legitimate older accounts able to sign in.
  if (!signup) return null;
  if (Array.from(value).length < minSignupPasswordLength) {
    return `Use at least ${minSignupPasswordLength} characters.`;
  }
  if (!hasVisibleContent(value)) return 'Enter a password with visible characters.';
  if (weakPasswords.has(value.toLowerCase()) || /^(.)\1{14,}$/su.test(value)) {
    return 'Choose a less predictable password.';
  }
  return null;
}

export function buildAuthSchemas(z) {
  const withCheck = (schema, check) =>
    schema.superRefine((value, context) => {
      const message = check(value);
      if (message) context.addIssue({ code: 'custom', message });
    });
  const email = z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Enter a valid email address.' }).max(254, 'Email is too long.'));
  const password = z.string().min(1, 'Enter your password.');
  const signupSchema = z.strictObject({
    displayName: withCheck(
      z.string().trim().min(1, 'Enter your display name.').max(60, 'Use at most 60 characters.'),
      displayNameIssue,
    ),
    username: withCheck(
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_]{3,24}$/, 'Use 3–24 letters, numbers, or underscores.'),
      usernameIssue,
    ),
    email,
    password: withCheck(password, (value) => passwordIssue(value, true)),
  });
  const loginSchema = z.strictObject({
    email,
    password: withCheck(password, (value) => passwordIssue(value, false)),
  });
  return { signupSchema, loginSchema };
}
