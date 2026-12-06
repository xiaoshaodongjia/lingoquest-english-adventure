export const SPEECH_SPEEDS = Object.freeze([
  Object.freeze({ id: 'auto', title: '跟随学习方式', description: '沿用当前学习方式的舒缓语速。' }),
  Object.freeze({
    id: 'slow',
    title: '慢一点',
    description: '放慢词句，给自己多一点听清的时间。',
    rate: 0.7,
  }),
  Object.freeze({
    id: 'natural',
    title: '日常节奏',
    description: '用接近日常的节奏，再听一遍熟悉的表达。',
    rate: 1,
  }),
]);

export function normalizeSpeechSpeed(value) {
  return typeof value === 'string' && SPEECH_SPEEDS.some((item) => item.id === value) ? value : 'auto';
}

export function getSpeechRate(profile, modeRate = 0.85) {
  let preference;
  try {
    preference = Object.getOwnPropertyDescriptor(profile || {}, 'speechSpeed')?.value;
  } catch {
    preference = undefined;
  }
  const selected = SPEECH_SPEEDS.find((item) => item.id === normalizeSpeechSpeed(preference));
  const fallback =
    typeof modeRate === 'number' && Number.isFinite(modeRate) && modeRate >= 0.5 && modeRate <= 1.2
      ? modeRate
      : 0.85;
  return selected.rate || fallback;
}
