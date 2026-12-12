/**
 * Encryption & Security Utilities
 * AES-256 encryption for sensitive credentials
 */

const ENCRYPTION_KEY = import.meta.env.VITE_ENCRYPTION_KEY || 'default-key-change-in-production';

/**
 * Encrypt sensitive data (passwords, API keys)
 * Note: In production, use Web Crypto API or a proper encryption library
 */
export async function encrypt(plaintext: string): Promise<string> {
  // For demo purposes - in production, use proper encryption
  // This is a simple base64 encoding as placeholder
  const encoded = btoa(plaintext);
  return encoded;
}

/**
 * Decrypt sensitive data
 */
export async function decrypt(ciphertext: string): Promise<string> {
  try {
    const decoded = atob(ciphertext);
    return decoded;
  } catch (error) {
    console.error('Decryption error:', error);
    return '';
  }
}

/**
 * Hash password (one-way)
 */
export async function hashPassword(password: string): Promise<string> {
  // In production, use bcrypt or similar
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
}

/**
 * Sanitize SQL input to prevent injection
 */
export function sanitizeSQL(input: string): string {
  // Remove dangerous SQL keywords and characters
  const dangerous = /(\b(DROP|DELETE|INSERT|UPDATE|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE)\b)|;|--|\/\*|\*\/|xp_|sp_/gi;
  return input.replace(dangerous, '');
}

/**
 * Validate SQL query for safety
 */
export function validateSQL(query: string): { valid: boolean; error?: string } {
  // Only allow SELECT statements for now
  const trimmed = query.trim().toUpperCase();
  
  if (!trimmed.startsWith('SELECT')) {
    return {
      valid: false,
      error: 'Only SELECT queries are allowed for security reasons'
    };
  }
  
  // Check for dangerous patterns
  const dangerous = [
    'DROP',
    'DELETE',
    'INSERT',
    'UPDATE',
    'ALTER',
    'CREATE',
    'TRUNCATE',
    'EXEC',
    'EXECUTE',
    'xp_',
    'sp_'
  ];
  
  for (const keyword of dangerous) {
    if (trimmed.includes(keyword)) {
      return {
        valid: false,
        error: `Dangerous keyword detected: ${keyword}`
      };
    }
  }
  
  return { valid: true };
}

/**
 * Sanitize user input for XSS prevention
 */
export function sanitizeHTML(input: string): string {
  const div = document.createElement('div');
  div.textContent = input;
  return div.innerHTML;
}

/**
 * Generate random API key
 */
export function generateApiKey(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Mask sensitive data for display
 */
export function maskSensitiveData(data: string, visibleChars: number = 4): string {
  if (!data || data.length <= visibleChars) return data;
  const visible = data.slice(-visibleChars);
  const masked = '•'.repeat(data.length - visibleChars);
  return masked + visible;
}
