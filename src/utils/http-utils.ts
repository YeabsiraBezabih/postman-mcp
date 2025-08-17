// HTTP utility functions for the enhanced MCP Postman server

import { HttpMethod } from '../types/index.js';

/**
 * Parse URL and extract components
 */
export function parseUrl(url: string): {
  protocol: string;
  hostname: string;
  port: string | null;
  pathname: string;
  search: string;
  hash: string;
} {
  try {
    const urlObj = new URL(url);
    return {
      protocol: urlObj.protocol,
      hostname: urlObj.hostname,
      port: urlObj.port || null,
      pathname: urlObj.pathname,
      search: urlObj.search,
      hash: urlObj.hash
    };
  } catch (error) {
    // Fallback for malformed URLs
    return {
      protocol: '',
      hostname: '',
      port: null,
      pathname: url,
      search: '',
      hash: ''
    };
  }
}

/**
 * Build URL from components
 */
export function buildUrl(components: {
  protocol?: string;
  hostname: string;
  port?: string | number;
  pathname?: string;
  search?: string;
  hash?: string;
}): string {
  const { protocol = 'https:', hostname, port, pathname = '/', search = '', hash = '' } = components;
  
  let url = `${protocol}//${hostname}`;
  if (port) {
    url += `:${port}`;
  }
  url += pathname;
  if (search) {
    url += search.startsWith('?') ? search : `?${search}`;
  }
  if (hash) {
    url += hash.startsWith('#') ? hash : `#${hash}`;
  }
  
  return url;
}

/**
 * Normalize HTTP headers (convert to lowercase keys)
 */
export function normalizeHeaders(headers: Record<string, string>): Record<string, string> {
  const normalized: Record<string, string> = {};
  
  for (const [key, value] of Object.entries(headers)) {
    normalized[key.toLowerCase()] = value;
  }
  
  return normalized;
}

/**
 * Merge HTTP headers with defaults
 */
export function mergeHeaders(
  defaultHeaders: Record<string, string>,
  customHeaders: Record<string, string> = {}
): Record<string, string> {
  return { ...defaultHeaders, ...customHeaders };
}

/**
 * Validate HTTP method
 */
export function isValidHttpMethod(method: string): method is HttpMethod {
  const validMethods: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  return validMethods.includes(method.toUpperCase() as HttpMethod);
}

/**
 * Get default headers for a request
 */
export function getDefaultHeaders(contentType?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'Postman-MCP-Server/1.0.0',
    'Accept': '*/*',
    'Accept-Encoding': 'gzip, deflate, br'
  };
  
  if (contentType) {
    headers['Content-Type'] = contentType;
  }
  
  return headers;
}

/**
 * Parse query string to object
 */
export function parseQueryString(queryString: string): Record<string, string> {
  const params: Record<string, string> = {};
  
  if (!queryString || queryString === '?') {
    return params;
  }
  
  const searchParams = new URLSearchParams(queryString.startsWith('?') ? queryString.slice(1) : queryString);
  
  for (const [key, value] of searchParams.entries()) {
    params[key] = value;
  }
  
  return params;
}

/**
 * Build query string from object
 */
export function buildQueryString(params: Record<string, string | number | boolean>): string {
  const searchParams = new URLSearchParams();
  
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      searchParams.append(key, String(value));
    }
  }
  
  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : '';
}

/**
 * Extract status code category
 */
export function getStatusCodeCategory(statusCode: number): 'success' | 'redirect' | 'client-error' | 'server-error' | 'unknown' {
  if (statusCode >= 200 && statusCode < 300) return 'success';
  if (statusCode >= 300 && statusCode < 400) return 'redirect';
  if (statusCode >= 400 && statusCode < 500) return 'client-error';
  if (statusCode >= 500 && statusCode < 600) return 'server-error';
  return 'unknown';
}

/**
 * Check if status code indicates success
 */
export function isSuccessStatusCode(statusCode: number): boolean {
  return statusCode >= 200 && statusCode < 300;
}

/**
 * Check if status code indicates client error
 */
export function isClientErrorStatusCode(statusCode: number): boolean {
  return statusCode >= 400 && statusCode < 500;
}

/**
 * Check if status code indicates server error
 */
export function isServerErrorStatusCode(statusCode: number): boolean {
  return statusCode >= 500 && statusCode < 600;
}

/**
 * Get retryable status codes
 */
export function getRetryableStatusCodes(): number[] {
  return [
    408, // Request Timeout
    429, // Too Many Requests
    500, // Internal Server Error
    502, // Bad Gateway
    503, // Service Unavailable
    504  // Gateway Timeout
  ];
}

/**
 * Check if status code is retryable
 */
export function isRetryableStatusCode(statusCode: number): boolean {
  return getRetryableStatusCodes().includes(statusCode);
}
