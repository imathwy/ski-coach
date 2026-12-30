import type { Plugin } from 'vite';

type Words = Record<string, string>;
export function lang(name: 'zh' | 'en'): Plugin;
export function translate(file: string, code: string, en: boolean, words: Words | null, fail: (why: string) => void): string;
export function wordsOf(file: string): string;
