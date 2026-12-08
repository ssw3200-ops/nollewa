# 놀러와 — 실제 서버 연결 방법 (Supabase + GitHub Pages)

## 구조

| 부분 | 어디서 | 하는 일 |
|---|---|---|
| 앱 화면 | GitHub Pages (무료) | 초대장 꾸미기, 받는 사람 초대장 화면 |
| 데이터 | Supabase (무료로 시작) | 초대장 저장, 참석 응답, 댓글 |
| 사진·영상 | Supabase Storage | 초대장에 넣은 사진과 영상 |

- 만드는 사람: `https://아이디.github.io/nollewa/` 에서 꾸미고 **초대장 완성**을 누르면 링크가 생깁니다.
- 받는 사람: `…/nollewa/?i=초대장번호` 링크로 앱 설치 없이 열고, 이름을 넣은 뒤 참석 응답과 댓글을 남깁니다.
- `config.js` 가 비어 있으면 지금처럼 서버 없는 데모로 동작합니다.

## 1. Supabase 프로젝트 만들기 (5분)

1. https://supabase.com 에 가입하고 **New project**를 누릅니다.
   - Region: **Northeast Asia (Tokyo) — existing project region: ap-northeast-1**
   - Database password: 아무 데나 따로 적어 두기
2. 왼쪽 메뉴 **SQL Editor** → `supabase/schema.sql` 내용을 전부 붙여 넣고 **Run**을 누릅니다.
   - 이미 예전 schema.sql 을 실행했다면 `supabase/002_rsvp_sticker.sql` 만 추가로 Run 하면 됩니다 (모임 스티커 기능).
   - "Success" 가 나오면 끝입니다. 여러 번 실행해도 안전합니다.
3. **Project Settings → API**(또는 API Keys)에서 두 값을 복사합니다.
   - Project URL (예: `https://abcd1234.supabase.co`)
   - 공개 키: `anon` / `publishable` 키
   - ⚠️ `service_role` / `secret` 키는 절대 쓰지 않습니다.
4. `config.js` 의 `url`, `key` 에 붙여 넣습니다.

## 2. GitHub Pages에 올리기

1. GitHub에서 **New repository** → 이름 `nollewa`, Public으로 만듭니다.
2. **Add file → Upload files** 로 이 폴더의 파일을 전부 끌어다 놓고 Commit 합니다.
   - 올릴 것: `index.html`, `config.js`, `templates.json`, `ph/`, `bgm/`, `stk/`, `fx/`
   - GitHub 웹 업로드는 한 번에 100개까지라 `stk/` 폴더는 두 번에 나눠 올립니다.
   - `supabase/`, `README.md` 는 올려도 되고 안 올려도 됩니다.
3. **Settings → Pages → Branch: main / (root) → Save** 를 누릅니다.
4. 1~2분 뒤 `https://아이디.github.io/nollewa/` 로 접속합니다.

## 3. 테스트 순서

1. 폰으로 접속 → 꾸미기 → 파티 정보 입력 → **초대장 완성**을 누릅니다.
2. 링크 복사 → 카톡 "나와의 채팅"에 붙여 넣고 엽니다.
3. 받는 사람 화면에서 이름 입력 → **갈게!** → 댓글을 남깁니다.
4. 만든 사람 화면의 **초대장** 탭에서 응답이 보이면 성공입니다. 20초마다 자동으로 새로 고칩니다.


## 4. 카카오톡 미리보기 공유 (선택)

설정하면 공유 화면에 노란 **카카오톡으로 보내기** 버튼이 생기고, 초대장 사진·제목·날짜가 담긴 카드로 전송됩니다.

1. https://developers.kakao.com 로그인 → **앱 만들기** (앱 이름: 놀러와)
2. **앱 → 플랫폼 키 → JavaScript 키**를 복사합니다.
3. 같은 JavaScript 키 설정의 **JavaScript SDK 도메인**에 `https://ssw3200-ops.github.io`를 등록합니다.
4. **제품 링크 관리 → 웹 도메인**에도 `https://ssw3200-ops.github.io`를 등록합니다. 카드 안 '초대장 열기' 링크용입니다.
5. GitHub의 `config.js`에 `kakaoKey: '복사한 JavaScript 키'` 한 줄을 추가합니다.

- 카카오톡 버튼으로 보내면 초대장마다 다른 사진 카드가 나갑니다. 발행할 때 800×800 미리보기 이미지를 자동으로 만들어 저장소에 올립니다.
- 링크 주소만 복사해서 붙여 넣으면 사이트 공통 미리보기(샴페인 사진 + "파티 초대장이 도착했어요")가 나옵니다.


## 5. 카카오 로그인 (선택 · 초대장 만드는 사람만)

링크를 만들 때 **카카오로 계속하기** 또는 **로그인 없이 만들기** 중에서 고릅니다.
- 로그인: 어느 폰에서든 '내 초대장'을 보고 고칠 수 있습니다.
- 로그인 없이(게스트): 이 폰에서만 고칠 수 있습니다. 나중에 로그인하면 내 계정으로 자동으로 옮겨집니다.
**받는 사람**은 지금처럼 로그인 없이 링크로 열고 응답합니다.

### ① 카카오 디벨로퍼스 (4번에서 만든 앱 그대로 사용)
1. **앱 → 플랫폼 키 → REST API 키**를 복사합니다. Supabase에서 Client ID로 씁니다.
2. **카카오 로그인 → 사용 설정 ON**으로 바꿉니다.
3. **카카오 로그인 → Redirect URI**에 `https://<프로젝트ID>.supabase.co/auth/v1/callback`을 등록합니다.
4. **카카오 로그인 → 보안 → Client Secret**: 코드를 생성하고 '사용함'으로 바꾼 뒤 코드를 복사합니다.
5. **동의항목**에서 닉네임·프로필 사진을 '필수' 또는 '선택'으로 켭니다. 이메일은 필요 없습니다.

### ② Supabase
1. **Authentication → Sign In / Providers → Kakao**를 켭니다.
   - Client ID: REST API 키
   - Client Secret: ①-4에서 복사한 코드
   - **Allow users without an email**을 켭니다. 이메일 동의항목은 비즈앱만 쓸 수 있습니다.
2. **Authentication → URL Configuration**
   - Site URL: `https://ssw3200-ops.github.io/nollewa/`
   - Redirect URLs에도 같은 주소를 추가합니다.
3. **SQL Editor**에서 `supabase/003_kakao_login.sql` → `supabase/004_guest_mode.sql` 순서로 Run 합니다.

### 문제 해결
- 로그인할 때 **KOE205 (account_email)** 오류가 나면 Supabase가 이메일을 요청하고 있는 것입니다. ②-1의 'Allow users without an email'을 다시 확인하세요. 그래도 안 되면 카카오 앱을 '개인 개발자 비즈앱'으로 전환하고 이메일 동의항목을 켭니다.
- **KOE006**은 ①-3의 Redirect URI 오타입니다.
- 로그인 없이 만든 초대장은 로그인할 때마다 확인해서 자동으로 내 계정으로 옮겨집니다.

## 6. 관리자 모드 (마음에 안 드는 템플릿·스티커 지우기)

1. 주소 끝에 `?admin=1`을 붙여 엽니다. 예: `https://ssw3200-ops.github.io/nollewa/?admin=1`
2. 템플릿·포토 배경·컬러·프레임·스티커·효과·음악의 빨간 ✕를 누르면 목록에서 숨겨집니다.
3. 위쪽 빨간 줄에서 **방금 것 되돌리기**, **전부 되돌리기**를 할 수 있습니다.
4. 이렇게 숨긴 것은 **내 폰에만** 적용됩니다. 모두에게 적용하려면 **hidden.json 받기**로 받은 파일을 GitHub의 `nollewa/` 폴더에 올립니다. 또는 **목록 복사**로 복사한 내용을 Claude에게 보내면 파일 자체를 지워 드립니다.
5. 끝나면 `?admin=0`으로 한 번 열면 관리자 모드가 꺼집니다.

## 보안 구조

- 테이블은 외부에서 직접 읽고 쓸 수 없고, 정해진 함수 7개로만 접근합니다.
  - `create_party`, `update_party`, `get_party`, `set_rsvp`, `add_comment`, `set_rsvp_sticker`, `my_rsvp`
- 모임 스티커(📸 사진 담당 / 🍗 먹으러 감 / 🪩 끝까지 남음)는 본인 응답이 '갈게'일 때만, 이 세 값만 저장됩니다. '고민 중'·'못 가'로 바꾸면 자동으로 지워집니다.
- 초대장 수정은 만든 사람 폰에 저장된 수정 키가 있어야 됩니다. 키는 서버에서 밖으로 내보내지 않습니다.
- 손님마다 브라우저에 고유 키가 생겨서 응답을 바꾸면 덮어씁니다. 댓글은 한 사람당 초대장 하나에 20개까지입니다.
- 사진·영상은 30MB까지, 이미지와 영상 형식만 올릴 수 있습니다.

## 무료 요금제 한도 (2026.12 기준)

- DB 500MB, 파일 1GB, 전송량 5GB/월
- 일주일 동안 사용이 없으면 프로젝트가 일시정지됩니다. 대시보드에서 Resume을 누르면 데이터 그대로 돌아옵니다.
- 정식 오픈 전에 Pro($25/월)로 올리면 일시정지가 없습니다.

## 다음 단계 (출시 전)

- 네이버 지도 정확한 위치: 지금은 주소로 네이버 지도를 검색해서 여는 방식입니다. 네이버 클라우드 Maps API(주소→좌표)를 붙이면 초대장에 지도 핀을 바로 보여 주고, 길찾기도 목적지가 찍힌 상태로 열 수 있습니다.

- 카톡 링크 미리보기: 초대장마다 제목과 사진이 나오게 하기 (Supabase Edge Function)
- 카카오 로그인: 내가 만든 초대장 목록, 다른 폰에서도 이어서 수정
- 실시간 알림: "지수님이 참석을 눌렀어요"
- 사진·영상 업로드 남용 방지: 로그인한 사람만 업로드
- Capacitor로 안드로이드 앱 포장 (같은 서버 그대로 사용)
