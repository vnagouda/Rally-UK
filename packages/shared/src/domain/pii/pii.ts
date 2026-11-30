export const PHONE_REGEX =
  /(?:(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)7\d{3}\)?[\s.-]?\d{3}[\s.-]?(?:\d{3}|\d{4}))|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)7\d{3}\)?[\s.-]?\d{6})|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)1\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{3,4})|(?:(?:\+44[\s.-]?(?:\(0\)[\s.-]?)?|\(?0)2\d{1,2}\)?[\s.-]?\d{3,4}[\s.-]?\d{4})|(?:\b(?:\+?[\s.-]*4[\s.-]*4|0)[\s.-]*[127](?:[\s.-]*\d){9}\b))/i;

export const EMAIL_REGEX =
  /(?:[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)|(?:[a-zA-Z0-9_.+-]+\s*\[at\]\s*[a-zA-Z0-9-]+\s*(?:\[dot\]|\.)\s*[a-zA-Z0-9-.]+)|(?:[a-zA-Z0-9_.+-]+\s*\(at\)\s*[a-zA-Z0-9-]+\s*(?:\(dot\)|\.)\s*[a-zA-Z0-9-.]+)/i;

export const URL_REGEX =
  /(?:https?:\/\/[^\s]+)|(?:\b(?:bit\.ly|t\.me|wa\.me|tinyurl\.com)(?:\/[^\s]*)?)|(?:\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:co\.uk|org\.uk|gov\.uk|com|org|io|net|app)\b(?:\/[^\s]*)?)/i;

/**
 * Global combined regex for multi-match sanitization in a single pass.
 * Evaluates URLs, Emails, and Phone numbers in unified order without partial mangling.
 */
const COMBINED_CONTACT_GLOBAL_REGEX = new RegExp(
  `(?:${URL_REGEX.source})|(?:${EMAIL_REGEX.source})|(?:${PHONE_REGEX.source})`,
  "gi"
);

export interface ContactFilterResult {
  isValid: boolean;
  reason?: "CONTAINS_CONTACT_INFO";
}

/**
 * Text & Contact Info Sanitization (Spec §6.11, R-SAF-4)
 * Stateless detection: individual regexes lack the 'g' flag, ensuring immunity
 * from RegExp.lastIndex state mutation across concurrent calls.
 */
export function containsContactInfo(text: string): boolean {
  return PHONE_REGEX.test(text) || EMAIL_REGEX.test(text) || URL_REGEX.test(text);
}

export function filterContactInfo(text: string): ContactFilterResult {
  if (containsContactInfo(text)) {
    return {
      isValid: false,
      reason: "CONTAINS_CONTACT_INFO",
    };
  }
  return { isValid: true };
}

/**
 * Redacts all occurrences of phone numbers, email addresses, and URLs from free text.
 * Uses a single-pass global regex to prevent secondary contact leakage and intermediate mangling.
 */
export function sanitizeContactInfo(
  text: string,
  replacement = "[contact info redacted]"
): string {
  return text.replace(COMBINED_CONTACT_GLOBAL_REGEX, replacement);
}
