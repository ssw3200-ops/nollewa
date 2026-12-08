# 꼬모(COMO) 인수인계

기준일: 2026-12-08. 새 작업 전 AGENTS.md와 TASKS.md도 읽는다.

## 서비스
2030 친구 모임용 모바일 초대장 웹앱(한국판 Partiful). 만든 사람이 초대장을 꾸며 카톡 링크로 공유하면 친구가 앱 설치·로그인 없이 참석 응답·댓글을 남긴다.
- 이름: 꼬모(COMO), 슬로건: 초대장은 힙하게, 모임은 완벽하게
- 운영: 세아이랩(개인, 사업자 미등록), 소셜 네트워킹
- 저장소: ssw3200-ops/nollewa
- 운영: https://ssw3200-ops.github.io/nollewa/ (main)
- 개인정보처리방침: https://ssw3200-ops.github.io/nollewa/privacy.html
- 개발 기준: dev (공통 인수인계 문서). 운영 승인 전 main 병합 금지.

## 기술 구성
- index.html 단일 파일(classic script): #ps 시작, #p0 꾸미기, #p1 초대장 보기, #p2 스토리, #p3 공유
- templates.json(80개, 인수인계 기준), ph/, bgm/, stk/(STK_PACKS), fx/, icon/
- manifest.json, sw.js: PWA. privacy.html: 개인정보처리방침.
- Supabase 프로젝트 hgngtiwutjygcpplbmgs, ap-northeast-1(인수인계 기준). RLS 및 SECURITY DEFINER RPC 중심, 일부 관리자/Storage 접근은 별도 권한 정책 확인.
- config.js: 기존 공개 키/URL 유지, secret/service_role 금지.
- SQL 적용 완료라고 전달받은 범위: schema.sql, 002_rsvp_sticker.sql, 003_kakao_login.sql, 004_guest_mode.sql, 005_hidden_items.sql. 실제 운영 DB 적용 상태는 별도 검증 필요.
- 카카오 로그인: Supabase Auth Kakao provider. 선택 로그인. 개인 개발자 비즈 앱 전환 완료(인수인계 기준). 닉네임 필수, 프로필 사진·이메일 선택. 채널: 꼬모 - 친구 모임 초대장.
- Auth Site URL: https://ssw3200-ops.github.io/nollewa/ ; Redirect URLs: https://ssw3200-ops.github.io/nollewa/** (인수인계 기준)
- android/ TWA, 패키지 com.seailab.kkomo. .github/workflows/android.yml. 서명 없는 AAB 빌드 성공(인수인계 기준). 실제 main의 android/app/build.gradle에서 compileSdk/targetSdk 36 확인(2026-12-08). 신규 빌드와 서명은 미검증.
- README.md: 서버 설정. 일부 내용은 과거 이름/설계이므로 실제 코드 및 최신 문서와 대조한다.

## 기존 기능 (인수인계 기준, 전체 회귀 테스트 미실시)
- 템플릿·포토 배경·프레임·스티커(움직이는 것 포함)·특수효과·문구·글꼴·BGM·디데이.
- 템플릿/랜덤은 배경·효과만 변경. 사용자 스티커·프레임·문구 스타일 유지.
- 상단 저장 버튼, 다른 초대장으로 이동할 때 저장 여부 확인.
- 시작 화면 모임 종류, 내 초대장, 보관한 초안 접기/펴기.
- 초대장 봉투 애니메이션, 게스트 응답(갈게/고민 중/못 가), 응답 스티커, 댓글.
- 선택 카카오 로그인, 게스트 생성 후 계정 이전, 여러 기기에서 로그인한 초대장 수정.
- 관리자 ?admin=1 / ?admin=0, 항목 숨김 및 서버 공유.
- 뒤로가기/새로고침 화면 복귀, 첫 방문 온보딩 3단계.

## 현재 출시 목표
- 개인 개발자 계정, 크리스마스 전 비공개 테스트 시작 목표.
- 신규 개인 계정 테스트 목표: 15~20명 모집, 최소 12명 연속 14일 참여. 정책 및 콘솔 요구사항은 신청 당시 재확인.
- 정식 출시 목표 2026년 12월 말~2027년 1월(검토 기간에 따라 변경).
- PWABuilder 또는 기존 android/ Actions로 AAB 생성. com.seailab.kkomo / 꼬모 / 1.0.0 / code 1(첫 업로드 기준). 업로드 키·비밀번호는 안전하게 백업하고 저장소에 올리지 않는다.
- TWA 도메인 검증: 현재 프로젝트 경로와 호스트 루트의 차이를 고려해 /.well-known/assetlinks.json 배치 가능 여부를 확인. 커스텀 도메인은 후보이며 미구매. Play App Signing 인증서 지문을 확인한다.

## 2026-12-08 코드 점검 및 진행 상태
- main에 AGENTS.md, HANDOFF.md, TASKS.md가 없어서 dev 브랜치에 신규 작성한다.
- main index.html의 openAcct()에는 로그아웃만 확인됨. 계정 삭제 요청/처리, 외부 삭제 요청 URL 구현 필요.
- parties.owner는 auth.users 삭제 시 SET NULL, rsvps/comments는 parties 삭제 시 CASCADE. Auth 사용자만 삭제하면 초대장/공개 미디어가 남을 수 있다. Storage API로 파일 삭제 및 게스트/댓글 데이터 범위 검토 필요.
- 기존 Storage는 media 버킷에 익명 업로드 허용 정책이 있어 남용 및 파일 수명 관리 점검 필요.
- 기존 관리자 기능은 디자인 항목 숨김이다. 사용자 생성 콘텐츠 신고·차단과 별도로 구현/검증한다.
- release/account-deletion-request-20261208 브랜치를 이전에 생성했지만 delete-account.html 및 supabase/006_account_deletion_requests.sql은 조회 시 404였다. 구현 완료로 간주하지 않는다. dev에서 작업을 새로 시작해도 된다.
- 운영 SQL, config.js, main 변경 없음. 실제 모바일 테스트 및 운영 DB 검증 미실시.
- 상세 우선순위와 완료 조건은 TASKS.md 참조.

## 운영자가 해야 할 일
Play Console 가입/인증($25, 실제 결제 화면 확인), 테스터 모집, 서명키 백업, 카카오 이름/아이콘 변경, 도메인 구매 여부 결정. 상표 출원 전 지정상품·서비스 재검토. 기존 KIPRIS 조사 결과는 확정 권리 판단 아님.

## 첫 방문 온보딩 개선 (feature/premium-onboarding, 2026-12-08)
- 기존 큰 이모지 3단계를 아이보리·버건디의 초대장/공유/참석 응답 모션 데모로 교체. 실제 기능을 표현하는 예시 화면이며 영상 파일/외부 이미지/추가 네트워크 요청 없음.
- 기존 nw_onb 완료 키와 GUEST boot 분기 유지. 기존 완료 사용자는 자동 재노출되지 않음. 건너뛰기, 이전/다음, 일시정지, 다시 보기, reduced-motion 지원.
- 단독 HTML 데모에서 Node 문법 검사, Chromium 390×844 및 320×568에서 버튼/자동 전환/일시정지 검증. 전체 앱 통합, 실제 폰 및 온라인 로그인 회귀 테스트는 미실시. main, Supabase, config.js 미변경.

## 운영 반영 (2026-12-08)
- 사용자 승인 후 main의 index.html만 반영(449027ceafa7b9d870ac479d416b36bd0563fb11), dev 동기화. 테스트 URL: https://ssw3200-ops.github.io/nollewa/?intro=1
- 전체 인라인 JS 문법 검사, 첫 방문/기존 방문/재생 링크/초대 링크 분기 모의 테스트 통과. 브라우저 통합 실행은 환경 제한으로 미검증, Pages 실제 배포 및 스마트폰 확인 필요. config.js 및 Supabase 변경 없음.

## 온보딩 조작 개선 (feature/story-onboarding)
- 3.5초 자동 전환, 하단 3개 진행 바 터치 시 해당 장면 이동 및 재생 재개, 이전/재생 버튼 제거. 하단 건너뛰기·다음 동일 폭과 높이, 마지막 다음은 시작하기로 변경하고 자동 종료하지 않음. 모션 감소 설정에서는 수동 이동.
- JS 문법 검사 및 가상 DOM/타이머에서 자동 전환·진행 바·다음·시작하기 검증. 브라우저/폰 실제 렌더링 검증 필요. 운영 미반영.

## 온보딩 조작 개선 운영 반영 (2026-12-08)
- 사용자 승인 후 main index.html 반영(910d16324c0d7cc65495ee73d51b08ddbf9b8c99), dev 동기화. 온보딩 블록 이외 동일 및 전체 인라인 JS 문법 검사 통과. 테스트 URL: https://ssw3200-ops.github.io/nollewa/?intro=1&v=2 . Pages 배포 및 실기기 확인 필요. config.js/Supabase 변경 없음.

## 꼬모 에디션 (feature/como-edition)
- 기존 항목 정리·삭제는 하지 않고, 벨벳 생일 초대장·나이트 가든·애프터 아워스 템플릿과 전용 배경 3종, 꼬모 에디션 장식 스티커 6종, 가장자리 애니메이션 ‘은은한 포일’을 추가했다.
- 기존 80개 템플릿, 사진 64개, 스티커, 효과 및 ID를 그대로 유지했다. 새 배경은 기존 배경/컬러/사용자 지정 컬러 뒤에 추가하여 기존 초안의 인덱스를 유지한다. 설정·운영 DB·main은 변경하지 않았다.
- Chromium 모바일 390px/320px에서 템플릿 검색·선택, 새 배경, 스티커 붙이기, 효과 적용 및 기존 인덱스 보존 검사 통과. 모의 서버 응답으로 공유받은 초대장의 새 디자인 표시 확인. 실제 휴대폰·카카오톡·운영 배포는 확인하지 않았다.
- 롤백: 병합하지 않거나 에디션 변경 커밋을 되돌린다. 에디션으로 만든 초대장이 이미 공유됐다면 신규 자산과 렌더러는 보존한다.
