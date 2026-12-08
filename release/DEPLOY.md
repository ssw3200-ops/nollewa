# GGomo 출시 배포 절차 — 검증 전 운영 적용 금지

## 1. Supabase
- 대시보드에서 실제 프로젝트 ID·리전·백업 가능 여부 확인. 운영자가 인증한 관리자 계정의 UID 확인.
- 기존 001~005가 적용된 별도 테스트 프로젝트에 release/upgrade-006-008.sql 실행. 전체 단일 트랜잭션. 기존 DB를 덮어쓰는 schema.sql 재실행 금지.
- 실제 운영 DB에서 실행 전 백업 및 테스트 결과 확인. SQL Editor에서 동일 파일을 실행할 수 있지만, 실행은 실제 DB 변경이다.
- Edge Functions → account-cleanup 함수 배포. 소스: supabase/functions/account-cleanup/index.ts. 서버 내장 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 이용. 프론트엔드/공개 저장소/채팅에 service role 키 입력 금지.
- 관리 권한은 public.app_admins에 실제 관리자 UID가 등록된 경우만 허용. 브라우저에서 관리자 계정 로그인 후 moderation.html 확인.
- 새 테스트 계정에서 초대장/사진/댓글을 만들고 계정 삭제 요청. 관리자에서 목록, 파일 소유권, 삭제 요청, 실제 공개 링크/파일 URL/인증 계정 제거 여부 확인. 다른 사용자 데이터가 남아있는지 확인. 다른 소유자 파일·공유 파일·익명 레거시 파일은 수동 검토. 운영 고객 데이터로 시험 금지.
- 위반 사진/영상은 초대장 숨김만으로 파일 URL 접근 차단이 되지 않으므로 Storage API를 이용해 실제 파일 제거가 필요.
- 익명 파일 업로드는 여전히 남용 가능. 정식 출시 전 별도 제한 또는 모니터링/차단 체계를 검증.

## 2. Android 업로드 키
- 기존 키가 있다면 반드시 재사용. 처음 생성할 경우 신뢰 가능한 본인 기기에서 JDK keytool 사용.
- 예: keytool -genkeypair -v -keystore ggomo-upload.p12 -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10000 -alias upload
- 비밀번호는 프롬프트에서 입력하고 안전하게 보관. 키를 공유 채팅이나 공개 GitHub에 올리지 않음.
- 로컬에서 키 파일을 Base64로 변환한 뒤 GitHub Actions Secrets에 ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS 등록. Bash: base64 -w 0 ggomo-upload.p12 (macOS: base64 -i ggomo-upload.p12). PowerShell: [Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path ggomo-upload.p12))).
- Actions → Android AAB → Run workflow → main 선택. 서명키 등록 후 실행. 현재 workflow는 서명 Secrets가 없으면 제출용 AAB를 생성하지 않음. versionCode는 이전 Play 업로드보다 큰 값. 임시 smoke test 키는 업로드용으로 사용하지 않는다.
- 실제 서명·AAB 파일 검증 후 Play Console 내부 테스트에 업로드. 이후 비공개 테스트 트랙을 별도로 설정.

## 3. Digital Asset Links
- Play Console → 앱 무결성 → 앱 서명 키 인증서의 SHA-256 복사. 업로드 인증서가 아니라 Google Play 앱 서명 인증서.
- https://ssw3200-ops.github.io/.well-known/assetlinks.json 에 게시. 프로젝트 페이지 /nollewa/.well-known 으로는 부족.
- GitHub 사용자 사이트 저장소 ssw3200-ops.github.io가 없는 상태로 조회되었으므로, 계정 소유자가 해당 이름의 공개 저장소를 만들고 Pages 설정 필요. 기존 프로젝트 페이지는 유지. 루트 저장소에 .nojekyll 파일 추가 및 .well-known/assetlinks.json 게시. release/assetlinks.example.json 예제의 지문은 실제 값으로 치환. 예제 그대로 공개 금지.
- 공개 URL 응답 200, JSON, redirect 없음 확인. Play에서 설치한 앱의 화면과 링크 열기 확인. 기존 OAuth redirect 및 카카오 공유 링크 유지.

## 4. 운영 배포
- 정책 CI, 브라우저 테스트, Android smoke, 실제 서명 빌드 및 스테이징 DB/Storage/Auth 결과 확인.
- 승인된 PR에서 main 최신 변경 사항을 보존하고 운영 반영. config.js 및 Search Console 인증 파일 보존. 운영 DB 변경과 웹 배포 순서 점검.
- 앱 개인정보처리방침, 이용약관, 삭제 요청 URL, 관리자 접근, 연락처 실제 동작 확인.
- Play 등록자료는 release/PLAY_CONSOLE.md. 실제 앱과 일치하는 답변만 제출.

## 현재 배포 상태 (2026-12-09)
- Supabase 006~010 및 account-cleanup v3 실제 배포 완료. 동일 SQL 재실행 불필요. 실제 테스트 계정의 로그인/Storage/Auth 삭제 E2E는 남아 있음.
- release/setup-upload-key.ps1: 최초 업로드 키를 신뢰할 수 있는 Windows PC에서 준비하고 GitHub Secrets를 등록할 때 사용. 기존 키가 있다면 반드시 재사용. `-Build` 옵션은 main의 Android AAB 실행을 요청한다.
- release/FINAL_SUBMISSION.md: 데이터 보안 입력 기준과 실기기 점검표. 실제 지원 채널과 카카오 수집 범위는 확인 후 제출.
- TWA 호스트 루트는 실제 HTTP 404. Play 앱 서명 인증서 SHA-256이 나온 후 별도 사용자 사이트 루트에 등록해야 함.
