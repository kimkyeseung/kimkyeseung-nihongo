import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { kanjiSeoPages } from './scripts/seo/plugin.ts'

/**
 * 발음 인식 시험(`/lab/asr`)용 모델 파일을 **개발 서버에서만** `/lab-models/*`로 내보낸다.
 * 수백 MB라 `public/`에 두면 빌드 결과에 그대로 복사되고, 저장소에도 넣지 않는다(.gitignore).
 */
function labModels(): Plugin {
  const root = path.resolve(import.meta.dirname, 'lab-models')
  return {
    name: 'lab-models',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/lab-models', (req, res, next) => {
        const file = path.join(root, decodeURIComponent((req.url ?? '').split('?')[0]))
        if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next()
        res.setHeader('Content-Length', fs.statSync(file).size)
        res.setHeader('Content-Type', file.endsWith('.json') ? 'application/json' : 'application/octet-stream')
        fs.createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    labModels(),
    react(),
    tailwindcss(),
    // 검색엔진용 한자 페이지(`/kanji/水`)·sitemap.xml·robots.txt를 빌드 끝에 dist에 쓴다(scripts/seo/plugin.ts).
    kanjiSeoPages(),
    VitePWA({
      // 강제 새로고침이 아니라 물어본다 — 회화/선생님 스트리밍 중이거나 2GB Gemma 모델을
      // 받는 중에 배포가 화면을 갈아치우면 안 된다(PwaUpdatePrompt.tsx가 짝이다).
      registerType: 'prompt',
      // hero.png(1.1MB)는 설치한 앱의 첫 화면(start_url `/`)이라 오프라인에서도 떠야 한다 —
      // 기본 globPatterns는 js/css/html뿐이라 안 넣으면 오프라인 대문에 깨진 그림이 뜬다.
      includeAssets: ['favicon.svg', 'favicon.ico', 'hero.png'],
      manifest: {
        name: '김계승 일본어',
        short_name: '김계승 일본어',
        description: '온디바이스 AI로 배우는 일본어',
        lang: 'ko',
        start_url: '/',
        display: 'standalone',
        // HomePage.tsx의 배경색과 정확히 같다(hero.png와 경계가 안 보이게 맞춘 색).
        background_color: '#faf4e4',
        // src/index.css의 --color-primary.
        theme_color: '#58cc02',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 앱 셸(작은/중간 청크)만 설치 시 미리 받는다. dictionary/kanjivg/kanji 세 청크는
        // 프로젝트가 이미 갖고 있는 "큰 정적 데이터는 실제로 그 페이지를 열 때만 받는다"
        // 원칙을 지키려고 제외한다(CLAUDE.md "번들 최적화" 절과 같은 이유) — 대신 아래
        // runtimeCaching이 그 페이지를 처음 열 때 캐시에 넣는다. dictionary 청크(~7.7MB)는
        // 빼지 않으면 Workbox의 기본 프리캐시 용량 제한(2MB)에 걸려 빌드가 실패한다.
        // `kanji/**`는 검색엔진용 한자 페이지 2천여 개(scripts/seo) — 앱은 index.html 하나로 그 주소를 그리므로
        // 미리 받을 이유가 없다. 넣으면 설치할 때 2천 개를 받는다.
        globIgnores: ['**/dictionary-*.js', '**/kanjivg-*.js', '**/kanji-*.js', 'kanji/**'],
        // 오프라인 상태에서 /kanji 같은 경로로 직접 들어와도 캐시된 셸을 돌려주고
        // react-router가 이어받게 한다.
        navigateFallback: '/index.html',
        // 파일로 있는 텍스트들은 앱 셸로 바꿔치지 않는다 — 서비스워커가 깔린 브라우저에서 주소창에 치면
        // index.html이 나와 앱의 404 화면이 떴다.
        navigateFallbackDenylist: [/^\/(robots\.txt|sitemap\.xml|ads\.txt)$/],
        runtimeCaching: [
          {
            // dictionary-*.js / kanjivg-*.js / kanji-*.js — 그 페이지를 실제로 한 번 열었을
            // 때만 캐시에 들어간다(위 globIgnores와 짝).
            urlPattern: /\/assets\/(dictionary|kanjivg|kanji)-.*\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'reference-data-v1',
              expiration: {
                maxEntries: 6, // 세 파일의 배포 전/후 해시가 잠깐 같이 남아도 되게 여유를 둠
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // 한자 「서체 보기」가 받는 한 글자짜리 조각(text= 주소). 글자마다 7개씩 쌓이므로 화면 글꼴과 캐시를
            // 나눈다 — 같이 두면 화면 글꼴이 밀려나 오프라인에서 시스템 폰트로 떨어진다. 아래 두 규칙보다 먼저여야 한다.
            urlPattern: /^https:\/\/fonts\.(googleapis\.com\/css2\?.*&text=|gstatic\.com\/l\/font\?).*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kanji-typefaces',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // index.html이 쓰는 Google Fonts(Jua/Kosugi Maru)는 cross-origin이라 프리캐시
            // 대상이 아니다 — 이게 없으면 오프라인에서 시스템 폰트로 떨어진다.
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              // Jua/Kosugi Maru는 CJK라 unicode-range로 수십~백여 개의 woff2로 쪼개져 온다
              // (한 화면에서만 14개를 받았다). 8개로 두면 계속 밀려나 오프라인에서 글꼴이
              // 군데군데 시스템 폰트로 떨어진다. 실제로 쓴 조각만 들어오므로 넉넉히 둔다.
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
        cleanupOutdatedCaches: true,
        // 처음 깔린 서비스워커가 지금 열린 페이지를 바로 맡는다. 없으면 첫 방문 동안 연
        // 사전·한자 데이터가 runtimeCaching을 거치지 않아, 그날 본 페이지도 오프라인에서
        // 안 열린다. 업데이트는 여전히 PwaUpdatePrompt가 물어본다(skipWaiting은 켜지 않는다 —
        // 새 버전은 사용자가 "새로고침"을 눌러야 대기 상태에서 넘어온다).
        clientsClaim: true,
      },
      // 개발 서버(vite dev)에는 서비스워커를 켜지 않는다 — 사용자가 직접 띄워 쓰는 HMR
      // 루프를 건드리지 않기 위함. 오프라인 테스트는 `npm run build && npm run preview`로.
      devOptions: {
        enabled: false,
      },
    }),
  ],
})
