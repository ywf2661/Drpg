// 대사 속 주인공 이름: 글에 {name}을 쓰면 시작할 때 지은 아이디로 바뀐다.
// 조사가 붙으면 {name:이라고/라고}처럼 [받침 있을 때/없을 때]를 적는다. 한글이 아닌 끝 글자(영문·숫자)는 받침을 알 수 없어 '(이)라고'·'이(가)'처럼 둘 다 보인다
export const NAME_FALLBACK = '모험가'; // 아이디가 없던 옛 저장

const batchim = (s: string): boolean | null => {
  const c = s.charCodeAt(s.length - 1) - 0xac00;
  return c >= 0 && c < 11172 ? c % 28 > 0 : null;
};

export function josa(name: string, pair: string) {
  const [hard, soft] = pair.split('/');
  const b = batchim(name);
  if (b !== null) return name + (b ? hard : soft);
  return name + (hard.endsWith(soft) ? `(${hard.slice(0, hard.length - soft.length)})${soft}` : `${hard}(${soft})`);
}

export const fillName = (text: string, name: string) => {
  const n = name.trim() || NAME_FALLBACK;
  return text.replace(/\{name(?::([^/}]+\/[^}]+))?\}/g, (_, pair?: string) => (pair ? josa(n, pair) : n));
};
