import type { Sharp } from 'sharp'

export function openImage(buf: Buffer, mime: string): Promise<Sharp>
export function displays(base: Sharp): Promise<{ hi: Buffer, sm: Buffer, width: number, height: number }>
export function filmStrip(frames: Buffer[], shape?: { width: number, height: number }): Promise<Buffer>
