export function classifyResourceType(url: string | undefined, contentType: string | undefined): string {
  if (url) {
    try {
      const u = new URL(url)
      if (u.pathname === '/' || u.pathname === '') return 'Doc'
      const segments = u.pathname.split('/')
      const lastSegment = segments[segments.length - 1]
      const dotIdx = lastSegment.lastIndexOf('.')
      if (dotIdx >= 0) {
        const ext = lastSegment.substring(dotIdx + 1).toLowerCase()
        switch (ext) {
          case 'html':
          case 'htm':
            return 'Doc'
          case 'css':
            return 'CSS'
          case 'js':
          case 'mjs':
            return 'JS'
          case 'woff':
          case 'woff2':
          case 'ttf':
          case 'otf':
          case 'eot':
            return 'Font'
          case 'png':
          case 'jpg':
          case 'jpeg':
          case 'gif':
          case 'svg':
          case 'webp':
          case 'ico':
          case 'bmp':
          case 'avif':
            return 'Img'
          case 'mp3':
          case 'mp4':
          case 'wav':
          case 'ogg':
          case 'webm':
          case 'flac':
          case 'm4a':
          case 'm3u8':
            return 'Media'
          case 'wasm':
            return 'Wasm'
          case 'webmanifest':
            return 'Manifest'
          case 'zip':
          case 'rar':
          case '7z':
          case 'gz':
          case 'tar':
          case 'bz2':
            return 'Other'
        }
      }
    } catch (_e) {
      // ignore
    }
  }
  if (contentType) {
    const ct = contentType.toLowerCase()
    if (ct.includes('text/html')) return 'Doc'
    if (ct.includes('css')) return 'CSS'
    if (ct.includes('javascript')) return 'JS'
    if (ct.includes('font')) return 'Font'
    if (ct.includes('image/')) return 'Img'
    if (ct.includes('video/') || ct.includes('audio/') || ct.includes('mpegurl')) return 'Media'
    if (ct.includes('wasm')) return 'Wasm'
    if (ct.includes('manifest')) return 'Manifest'
  }
  return 'Other'
}

export function classifyResourceTypeForMonitor(url: string | undefined, _contentType?: string): string {
  if (url) {
    try {
      const u = new URL(url)
      if (u.pathname === '/' || u.pathname === '') return 'Doc'
      const segments = u.pathname.split('/')
      const lastSegment = segments[segments.length - 1]
      const dotIdx = lastSegment.lastIndexOf('.')
      if (dotIdx >= 0) {
        const ext = lastSegment.substring(dotIdx + 1).toLowerCase()
        switch (ext) {
          case 'html':
          case 'htm':
            return 'Doc'
          case 'css':
            return 'CSS'
          case 'js':
          case 'mjs':
            return 'JS'
          case 'woff':
          case 'woff2':
          case 'ttf':
          case 'otf':
          case 'eot':
            return 'Font'
          case 'png':
          case 'jpg':
          case 'jpeg':
          case 'gif':
          case 'svg':
          case 'webp':
          case 'ico':
          case 'bmp':
          case 'avif':
            return 'Img'
          case 'mp3':
          case 'mp4':
          case 'wav':
          case 'ogg':
          case 'webm':
          case 'flac':
          case 'm4a':
          case 'm3u8':
            return 'Media'
          case 'wasm':
            return 'Wasm'
          case 'webmanifest':
            return 'Manifest'
        }
      }
    } catch (_e) {
      // ignore
    }
  }
  return 'Fetch/XHR'
}
