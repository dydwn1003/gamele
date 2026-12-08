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
