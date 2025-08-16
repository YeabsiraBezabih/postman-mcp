// Basic setup test to verify the testing framework

import { describe, it, expect } from 'vitest';

describe('Project Setup', () => {
  it('should have basic TypeScript support', () => {
    const message: string = 'Hello, TypeScript!';
    expect(message).toBe('Hello, TypeScript!');
  });

  it('should support ES modules', () => {
    const obj = { name: 'test', value: 42 };
    expect(obj).toEqual({ name: 'test', value: 42 });
  });
});