// @ts-expect-error gói này không kèm khai báo kiểu
import decode from 'heic-decode'

/** Giải mã HEIC thành điểm ảnh RGBA; libheif tự xoay theo hướng chụp */
export const decodeHeic = decode as (o: { buffer: Uint8Array }) => Promise<{ width: number, height: number, data: Uint8ClampedArray<ArrayBuffer> }>
