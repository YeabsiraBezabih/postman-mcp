// Security utility functions for the enhanced MCP Postman server
import bcrypt from 'bcrypt';

/**
 * Sanitize HTML content to prevent XSS attacks
 */
export function sanitizeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Sanitize SQL input to prevent SQL injection
 */
export function sanitizeSql(input: string): string {
  return input
    .replace(/'/g, "''")
    .replace(/--/g, '')
    .replace(/;/g, '')
    .replace(/\/\*/g, '')
    .replace(/\*\//g, '');
}

/**
 * Sanitize command line input to prevent command injection
 */
export function sanitizeCommand(input: string): string {
  return input
    .replace(/[;&|`$(){}[\]]/g, '')
    .replace(/</g, '')
    .replace(/>/g, '');
}

/**
 * Validate and sanitize file path to prevent path traversal attacks
 */
export function sanitizeFilePath(input: string): string {
  // Remove any path traversal attempts
  let sanitized = input
    .replace(/\.\./g, '')
    .replace(/\/\//g, '/')
    .replace(/\\/g, '/');
  
  // Ensure it doesn't start with absolute paths
  if (sanitized.startsWith('/') || sanitized.startsWith('\\')) {
    sanitized = sanitized.substring(1);
  }
  
  // Remove any remaining dangerous characters
  sanitized = sanitized.replace(/[<>:"|?*]/g, '');
  
  return sanitized;
}

/**
 * Validate and sanitize URL to prevent open redirect attacks
 */
export function sanitizeUrl(input: string): string {
  try {
    const url = new URL(input);
    
    // Check for dangerous protocols
    const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:'];
    if (dangerousProtocols.some(protocol => url.protocol.toLowerCase().startsWith(protocol))) {
      throw new Error('Dangerous protocol detected');
    }
    
    // Check for localhost or private IP addresses
    const hostname = url.hostname.toLowerCase();
    if (hostname === 'localhost' || 
        hostname === '127.0.0.1' || 
        hostname.startsWith('192.168.') ||
        hostname.startsWith('10.') ||
        hostname.startsWith('172.')) {
      throw new Error('Private/local network access not allowed');
    }
    
    return url.toString();
  } catch (error) {
    throw new Error(`Invalid or dangerous URL: ${input}`);
  }
}

/**
 * Validate and sanitize email address
 */
export function sanitizeEmail(input: string): string {
  const email = input.trim().toLowerCase();
  
  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new Error('Invalid email format');
  }
  
  // Check for dangerous patterns
  if (email.includes('javascript:') || email.includes('data:')) {
    throw new Error('Dangerous email pattern detected');
  }
  
  return email;
}

/**
 * Validate and sanitize API key
 */
export function sanitizeApiKey(input: string): string {
  const key = input.trim();
  
  // Remove any whitespace or special characters that might cause issues
  const sanitized = key.replace(/[^\w\-_]/g, '');
  
  if (sanitized.length < 8) {
    throw new Error('API key too short');
  }
  
  return sanitized;
}

/**
 * Validate and sanitize bearer token
 */
export function sanitizeBearerToken(input: string): string {
  const token = input.trim();
  
  // Remove 'Bearer ' prefix if present
  const cleanToken = token.replace(/^Bearer\s+/i, '');
  
  // Basic token validation
  if (cleanToken.length < 10) {
    throw new Error('Token too short');
  }
  
  // Remove any dangerous characters
    const sanitized = cleanToken.replace(/[^\w\-_.]/g, '');
  
  return sanitized;
}

/**
 * Validate and sanitize username
 */
export function sanitizeUsername(input: string): string {
  const username = input.trim();
  
  // Check length
  if (username.length < 3 || username.length > 50) {
    throw new Error('Username must be between 3 and 50 characters');
  }
  
  // Remove dangerous characters
  const sanitized = username.replace(/[^\w\-_.]/g, '');
  
  // Check for dangerous patterns
  if (sanitized.includes('admin') || sanitized.includes('root')) {
    throw new Error('Username contains restricted terms');
  }
  
  return sanitized;
}

/**
 * Validate and sanitize password
 */
export function sanitizePassword(input: string): string {
  const password = input.trim();
  
  // Check length
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }
  
  // Check complexity
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  
  if (!hasUpperCase || !hasLowerCase || !hasNumbers || !hasSpecialChar) {
    throw new Error('Password must contain uppercase, lowercase, numbers, and special characters');
  }
  
  return password;
}

/**
 * Check if string contains potentially dangerous content
 */
export function containsDangerousContent(input: string): boolean {
  const dangerousPatterns = [
    /javascript:/i,
    /data:/i,
    /vbscript:/i,
    /file:/i,
    /<script/i,
    /<\/script/i,
    /on\w+\s*=/i,
    /eval\s*\(/i,
    /expression\s*\(/i,
    /<iframe/i,
    /<\/iframe/i,
    /<object/i,
    /<\/object/i,
    /<embed/i,
    /<\/embed/i
  ];
  
  return dangerousPatterns.some(pattern => pattern.test(input));
}

/**
 * Validate content type for security
 */
export function validateContentType(contentType: string): boolean {
  const allowedTypes = [
    'application/json',
    'application/xml',
    'text/plain',
    'text/html',
    'text/css',
    'text/javascript',
    'application/javascript',
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/svg+xml'
  ];
  
  return allowedTypes.includes(contentType.toLowerCase());
}

/**
 * Validate file size for security
 */
export function validateFileSize(size: number, maxSize: number): boolean {
  return size <= maxSize;
}

/**
 * Validate file extension for security
 */
export function validateFileExtension(filename: string, allowedExtensions: string[]): boolean {
  const extension = filename.split('.').pop()?.toLowerCase();
  return extension ? allowedExtensions.includes(extension) : false;
}

/**
 * Generate secure random string
 */
export function generateSecureRandomString(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return result;
  }
  
/**
 * Hash sensitive data using bcrypt
 * @param data - The sensitive data to hash
 * @param saltRounds - Number of salt rounds (default: 10)
 * @returns Promise<string> - The hashed data
 */
export async function hashSensitiveData(data: string, saltRounds: number = 10): Promise<string> {
  try {
    const salt = await bcrypt.genSalt(saltRounds);
    const hash = await bcrypt.hash(data, salt);
    return hash;
  } catch (error) {
    throw new Error(`Failed to hash sensitive data: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Verify sensitive data against a bcrypt hash
 * @param data - The plain text data to verify
 * @param hash - The bcrypt hash to compare against
 * @returns Promise<boolean> - True if the data matches the hash
 */
export async function verifySensitiveData(data: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(data, hash);
  } catch (error) {
    throw new Error(`Failed to verify sensitive data: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Mask sensitive data for logging
 */
export function maskSensitiveData(input: string, type: 'email' | 'api-key' | 'token' | 'password'): string {
  switch (type) {
    case 'email': {
      const [localPart, domain] = input.split('@');
      if (localPart.length <= 2) {
        return `${localPart}***@${domain}`;
      }
      return `${localPart.substring(0, 2)}***@${domain}`;
    }
    case 'api-key':
    case 'token':
      if (input.length <= 8) {
        return '***';
      }
      return `${input.substring(0, 4)}***${input.substring(input.length - 4)}`;
      
    case 'password':
      return '********';
      
    default:
      return '***';
  }
}

/**
 * Validate security headers
 */
export function validateSecurityHeaders(headers: Record<string, string>): {
  valid: boolean;
  missing: string[];
  recommendations: string[];
} {
  const requiredHeaders = [
    'X-Content-Type-Options',
    'X-Frame-Options',
    'X-XSS-Protection',
    'Strict-Transport-Security'
  ];
  
  const missing: string[] = [];
  const recommendations: string[] = [];
  
  for (const header of requiredHeaders) {
    if (!headers[header]) {
      missing.push(header);
    }
  }
  
  // Check for additional security headers
  if (!headers['Content-Security-Policy']) {
    recommendations.push('Consider adding Content-Security-Policy header');
  }
  
  if (!headers['Referrer-Policy']) {
    recommendations.push('Consider adding Referrer-Policy header');
  }
  
  return {
    valid: missing.length === 0,
    missing,
    recommendations
  };
}
