// AI HOT 的接口只返回压缩内容。手表的 fetch 可能会、也可能不会自动解压，
// 所以这里统一按字节处理：是 gzip 就解压，不是就直接当 UTF-8 读。
const MAX_OUT = 256 * 1024

const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258]
const LEN_BITS = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0]
const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577]
const DIST_BITS = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13]
const ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]

function tree(lens) {
  const count = new Uint16Array(16)
  const offs = new Uint16Array(16)
  const symbol = new Uint16Array(lens.length)
  for (let i = 0; i < lens.length; i++) count[lens[i]]++
  count[0] = 0
  for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1]
  for (let i = 0; i < lens.length; i++) if (lens[i]) symbol[offs[lens[i]]++] = i
  return { count, symbol }
}

// 数据被截断时返回 { bytes, whole: false }，已经解出来的部分照样能用
function inflate(src, pos) {
  let out = new Uint8Array(32 * 1024)
  let bitBuf = 0
  let bitCnt = 0
  let op = 0

  function room(n) {
    if (op + n <= out.length) return
    if (op + n > MAX_OUT) throw new Error('too large')
    let size = out.length
    while (size < op + n) size *= 2
    const bigger = new Uint8Array(size)
    bigger.set(out.subarray(0, op))
    out = bigger
  }

  function bits(n) {
    while (bitCnt < n) {
      if (pos >= src.length) throw new Error('gzip: truncated')
      bitBuf |= src[pos++] << bitCnt
      bitCnt += 8
    }
    const v = bitBuf & ((1 << n) - 1)
    bitBuf >>>= n
    bitCnt -= n
    return v
  }

  function decode(t) {
    let code = 0
    let first = 0
    let index = 0
    for (let len = 1; len < 16; len++) {
      if (bitCnt === 0) {
        if (pos >= src.length) throw new Error('gzip: truncated')
        bitBuf = src[pos++]
        bitCnt = 8
      }
      code |= bitBuf & 1
      bitBuf >>>= 1
      bitCnt--
      const c = t.count[len]
      if (code - c < first) return t.symbol[index + code - first]
      index += c
      first = (first + c) << 1
      code <<= 1
    }
    throw new Error('gzip: bad code')
  }

  try {
    let last = 0
    while (!last) {
      last = bits(1)
      const type = bits(2)
      if (type === 0) {
        bitBuf = 0
        bitCnt = 0
        const len = src[pos] | (src[pos + 1] << 8)
        pos += 4
        const have = Math.min(len, Math.max(0, src.length - pos)) || 0
        room(have)
        out.set(src.subarray(pos, pos + have), op)
        pos += have
        op += have
        if (have !== len) throw new Error('gzip: truncated')
        continue
      }
      if (type === 3) throw new Error('gzip: bad block')

      let lt
      let dt
      if (type === 1) {
        const l = new Uint8Array(288)
        l.fill(8, 0, 144)
        l.fill(9, 144, 256)
        l.fill(7, 256, 280)
        l.fill(8, 280, 288)
        lt = tree(l)
        dt = tree(new Uint8Array(30).fill(5))
      } else {
        const nlen = bits(5) + 257
        const ndist = bits(5) + 1
        const ncode = bits(4) + 4
        const cl = new Uint8Array(19)
        for (let i = 0; i < ncode; i++) cl[ORDER[i]] = bits(3)
        const ct = tree(cl)
        const lens = new Uint8Array(nlen + ndist)
        let i = 0
        while (i < lens.length) {
          const s = decode(ct)
          if (s < 16) {
            lens[i++] = s
          } else {
            const v = s === 16 ? lens[i - 1] : 0
            let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7)
            while (r-- && i < lens.length) lens[i++] = v
          }
        }
        lt = tree(lens.subarray(0, nlen))
        dt = tree(lens.subarray(nlen))
      }

      for (;;) {
        let s = decode(lt)
        if (s === 256) break
        room(1)
        if (s < 256) {
          out[op++] = s
          continue
        }
        s -= 257
        let len = LEN_BASE[s] + bits(LEN_BITS[s])
        const d = decode(dt)
        const dist = DIST_BASE[d] + bits(DIST_BITS[d])
        if (dist > op) throw new Error('gzip: bad distance')
        room(len)
        while (len--) {
          out[op] = out[op - dist]
          op++
        }
      }
    }
  } catch (e) {
    if (e.message !== 'gzip: truncated') throw e
    return { bytes: out.subarray(0, op), whole: false }
  }
  return { bytes: out.subarray(0, op), whole: true }
}

function gunzip(src) {
  const flags = src[3]
  let pos = 10
  if (flags & 4) pos += 2 + (src[pos] | (src[pos + 1] << 8))
  if (flags & 8) while (src[pos++]) {}
  if (flags & 16) while (src[pos++]) {}
  if (flags & 2) pos += 2
  return inflate(src, pos)
}

function utf8(b) {
  const parts = []
  let units = []
  for (let i = 0; i < b.length; ) {
    const c = b[i++]
    if (c < 0x80) {
      units.push(c)
    } else if (c < 0xe0) {
      units.push(((c & 31) << 6) | (b[i++] & 63))
    } else if (c < 0xf0) {
      units.push(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63))
    } else {
      const p = (((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63)) - 0x10000
      units.push(0xd800 + (p >> 10), 0xdc00 + (p & 1023))
    }
    if (units.length > 1000) {
      parts.push(String.fromCharCode.apply(null, units))
      units = []
    }
  }
  parts.push(String.fromCharCode.apply(null, units))
  return parts.join('')
}

// 不同固件给的类型不一样：ArrayBuffer、Uint8Array、文字，甚至把字节塞进文字里
function toBytes(data) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (data && data.buffer) return new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength || data.buffer.byteLength)
  if (data && typeof data === 'object' && data.byteLength > 0) return new Uint8Array(data)
  if (typeof data === 'string' && data.charCodeAt(0) === 0x1f && (data.charCodeAt(1) & 255) === 0x8b) {
    const b = new Uint8Array(data.length)
    for (let i = 0; i < b.length; i++) b[i] = data.charCodeAt(i)
    return b
  }
  return null
}

// 返回 { text, kind, size }，kind 会显示在出错说明里
export function decode(data) {
  const bytes = toBytes(data)
  if (!bytes) {
    if (typeof data === 'string') return { text: data, kind: 's', size: data.length }
    if (data && typeof data === 'object') return { json: data, kind: 'j', size: 0 }
    return { text: '', kind: 'n', size: 0 }
  }
  if (bytes.length > MAX_OUT) throw new Error('too large')
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return { text: utf8(bytes), kind: 'b', size: bytes.length }
  const out = gunzip(bytes)
  return { text: utf8(out.bytes), kind: out.whole ? 'g' : 'gx', size: bytes.length }
}

// 响应被截断时，把 key 数组里已经完整的几条救回来；一条都没有就返回 null
export function salvage(text, key) {
  const head = text.indexOf('"' + key + '":[')
  if (head < 0) return null
  const start = head + key.length + 4
  let depth = 0
  let inside = false
  let end = -1
  for (let i = start; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (inside) {
      if (c === 92) i++
      else if (c === 34) inside = false
    } else if (c === 34) {
      inside = true
    } else if (c === 123 || c === 91) {
      depth++
    } else if (c === 125 || c === 93) {
      if (depth === 0) {
        end = i
        break
      }
      depth--
      if (depth === 0) end = i + 1
    }
  }
  if (end < 0) return null
  return { [key]: JSON.parse('[' + text.slice(start, end) + ']') }
}
