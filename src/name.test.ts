import { expect, test } from 'vitest';
import { fillName } from './name';

test('{name}은 아이디로, 빈 아이디는 모험가로', () => {
  expect(fillName('왔군, {name}.', '하늘')).toBe('왔군, 하늘.');
  expect(fillName('왔군, {name}.', '  ')).toBe('왔군, 모험가.');
  expect(fillName('이름 없는 글', '하늘')).toBe('이름 없는 글');
});

test('조사는 받침에 맞춘다', () => {
  expect(fillName('{name:이라고/라고} 했나', '하늘')).toBe('하늘이라고 했나');
  expect(fillName('{name:이라고/라고} 했나', '바다')).toBe('바다라고 했나');
  expect(fillName('{name:이/가} 왔다', '바다')).toBe('바다가 왔다');
});

test('한글이 아닌 끝 글자는 둘 다 보인다', () => {
  expect(fillName('{name:이라고/라고}', 'Kim')).toBe('Kim(이)라고');
  expect(fillName('{name:이/가}', 'neo7')).toBe('neo7이(가)');
});
