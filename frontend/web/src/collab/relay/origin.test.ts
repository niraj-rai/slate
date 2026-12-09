import { describe, expect, it } from 'vitest';
import { originAllowed } from './origin';

describe('relay origin check', () => {
  it('allows only the configured origins', () => {
    const setting = 'https://draw.example.com, https://preview.example.com/';
    expect(originAllowed('https://draw.example.com', setting)).toBe(true);
    expect(originAllowed('https://preview.example.com', setting)).toBe(true);
    expect(originAllowed('https://evil.example', setting)).toBe(false);
    expect(originAllowed('http://localhost:5173', setting)).toBe(false);
    expect(originAllowed(null, setting)).toBe(false);
  });

  it('serves only localhost when nothing is configured', () => {
    expect(originAllowed('http://localhost:5173', '')).toBe(true);
    expect(originAllowed('http://127.0.0.1:8080', undefined)).toBe(true);
    expect(originAllowed('https://draw.example.com', '')).toBe(false);
    expect(originAllowed('http://localhost.evil.example', '')).toBe(false);
    expect(originAllowed(null, '')).toBe(false);
  });
});
