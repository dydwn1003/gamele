# 온라인 대전 서버 올리기 (Render 무료)

서버(`fart_battle/server/server.js`)가 게임 페이지까지 같이 내려줘서, 배포가 끝나면 **주소 하나**로
누구나 접속해 빠른 매칭 · 공개방 · 친구 초대(링크/QR)로 대결할 수 있어요.

## 1. 가입
1. https://render.com 에서 **Sign up** → **GitHub로 가입**.
2. GitHub 가 묻는 권한 화면에서 `gamele` 저장소 접근을 허용.

## 2. 배포 (Blueprint)
1. Render 대시보드 오른쪽 위 **New +** → **Blueprint**.
2. 저장소 목록에서 `gamele` 선택.
3. **Branch** 를 작업 브랜치(`ccr-8e6b0143-dpzxd6`)로 고르거나, 먼저 main 에 합친 뒤 main 선택.
4. 저장소 맨 위의 `render.yaml` 을 읽어서 `fart-battle` 서비스(무료 플랜)가 보이면 **Apply**.
5. 몇 분 뒤 상태가 **Live** 가 되면 `https://fart-battle-xxxx.onrender.com` 같은 주소가 생겨요.

## 3. 확인
- `주소/health` 를 열면 `{"ok":true,...}` 가 나와야 해요.
- `주소` 를 폰 두 대로 열고 「온라인 대전」 → 한쪽은 「친구 초대하기」, 다른 쪽은 링크/QR 로 입장.
- 폰에서 공유 → **홈 화면에 추가** 하면 앱처럼 전체 화면으로 열려요.

## 알아둘 점
- 무료 플랜은 15분쯤 아무도 안 쓰면 잠들어서, 첫 접속에 30초~1분 걸려요. (유료 플랜이면 항상 켜져 있음)
- 게임을 고치고 GitHub 에 푸시하면 Render 가 자동으로 다시 배포해요.
- claude.ai 아티팩트 링크에서는 온라인 대전이 안 되고, 이 Render 주소에서만 돼요.
- 다른 곳(Fly.io, Railway, 내 서버 등)도 `node fart_battle/server/server.js` + `PORT` 환경변수면 그대로 돼요.

## 방귀 로켓 랭킹을 영구 저장하기 (Upstash, 무료)
랭킹은 지금 서버 안에 저장돼요. 무료 Render 는 잠들거나 다시 배포하면 저장 파일이 지워져서 **랭킹이 초기화**될 수 있어요.
계속 남기려면:
1. https://upstash.com 에 가입 → **Create Database** (Redis, 무료, 지역은 가까운 곳).
2. 만든 DB 화면의 **REST API** 칸에서 `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` 두 값을 복사.
3. Render → `fart-battle` 서비스 → **Environment** → 위 두 이름으로 값을 추가 → 저장하면 자동 재시작.
이후 랭킹은 Upstash 에 저장돼 서버가 잠들어도 유지돼요.

## 검색 노출 ("방귀 대결" 검색 시 나오게)

서버가 이미 내려주는 것: 제목·설명(meta description)·대표 주소(canonical)·미리보기(og:image → `/og.png`)·구조화 데이터(JSON-LD VideoGame)·`/robots.txt`·`/sitemap.xml`.

1. **구글** — https://search.google.com/search-console → 속성 추가 → "URL 접두어"에 `https://fart-battle.onrender.com/`
   → 확인 방법 "HTML 태그" → `content="..."` 안의 값만 복사 → Render 대시보드 Environment 에 `GOOGLE_SITE_VERIFICATION=값` 추가(자동 재배포)
   → 1~2분 뒤 "확인" → 왼쪽 "Sitemaps"에 `sitemap.xml` 제출 → "URL 검사"에 주소 넣고 "색인 생성 요청".
2. **네이버** — https://searchadvisor.naver.com → 웹마스터 도구 → 사이트 등록 `https://fart-battle.onrender.com`
   → "HTML 태그" 방식 → 값만 복사 → Render 에 `NAVER_SITE_VERIFICATION=값` 추가 → 소유 확인
   → 요청 → 사이트맵 제출(`https://fart-battle.onrender.com/sitemap.xml`), 웹 페이지 수집 요청.
3. 색인까지 보통 며칠~몇 주. 쇼츠·릴스 설명란, 블로그, 커뮤니티 글에 링크를 걸수록(백링크) 빨리·높게 뜬다.
4. 나중에 자체 도메인(예: fartbattle.kr)을 붙이면 Render 환경변수 `SITE_URL` 을 그 주소로 바꾼다.
