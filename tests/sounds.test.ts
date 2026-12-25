import { expect, it } from 'vitest'
import { synth, type SoundName } from '../app/utils/sounds'

it.each(['glass', 'switch', 'cap', 'peel'] as SoundName[])('tiếng %s ngắn, không vỡ, bắt đầu và kết thúc êm', (n) => {
  const d = synth(n)
  expect(d.length / 44100).toBeLessThan(0.3)
  expect(d.every(v => Number.isFinite(v) && Math.abs(v) <= 0.91)).toBe(true)
  expect(Math.abs(d[0]!)).toBeLessThan(0.05)
  expect(Math.abs(d.at(-1)!)).toBeLessThan(0.01)
})
