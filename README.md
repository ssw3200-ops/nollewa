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
   - Region: **Northeast Asia (Seoul)**
   - Database password: 아무 데나 따로 적어 두기
2. 왼쪽 메뉴 **SQL Editor** → `supabase/schema.sql` 내용을 전부 붙여 넣고 **Run**을 누릅니다.
   - "Success" 가 나오면 끝입니다. 여러 번 실행해도 안전합니다.
3. **Project Settings → API**(또는 API Keys)에서 두 값을 복사합니다.
   - Project URL (예: `https://abcd1234.supabase.co`)
   - 공개 키: `anon` / `publishable` 키
   - ⚠️ `service_role` / `secret` 키는 절대 쓰지 않습니다.
4. `config.js` 의 `url`, `key` 에 붙여 넣습니다.

## 2. GitHub Pages에 올리기

1. GitHub에서 **New repository** → 이름 `nollewa`, Public으로 만듭니다.
2. **Add file → Upload files** 로 이 폴더의 파일을 전부 끌어다 놓고 Commit 합니다.
   - 올릴 것: `index.html`, `config.js`, `templates.json`, `ph/`, `bgm/`
   - `supabase/`, `README.md` 는 올려도 되고 안 올려도 됩니다.
3. **Settings → Pages → Branch: main / (root) → Save** 를 누릅니다.
4. 1~2분 뒤 `https://아이디.github.io/nollewa/` 로 접속합니다.

## 3. 테스트 순서

1. 폰으로 접속 → 꾸미기 → 파티 정보 입력 → **초대장 완성**을 누릅니다.
2. 링크 복사 → 카톡 "나와의 채팅"에 붙여 넣고 엽니다.
3. 받는 사람 화면에서 이름 입력 → **갈게!** → 댓글을 남깁니다.
4. 만든 사람 화면의 **초대장** 탭에서 응답이 보이면 성공입니다. 20초마다 자동으로 새로 고칩니다.

## 보안 구조

- 테이블은 외부에서 직접 읽고 쓸 수 없고, 정해진 함수 5개로만 접근합니다.
  - `create_party`, `update_party`, `get_party`, `set_rsvp`, `add_comment`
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
