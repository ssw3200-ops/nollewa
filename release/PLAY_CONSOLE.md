# GGomo — Google Play 등록 패키지 (2026-12-08)
개발자: 세아이랩 / 앱 ID com.seailab.kkomo / 기본 언어 한국어 / 앱 / 무료 초기 출시 / 추천 카테고리 이벤트 또는 라이프스타일 / 한국 우선.
앱 이름: 꼬모 - 친구 모임 초대장
간단한 설명: 친구 모임을 위한 감각적인 초대장. 꾸미고 공유하고, 참석 응답까지 한 번에.
상세 설명:
초대장은 힙하게, 모임은 완벽하게.
생일 파티, 홈파티, 연말 모임, 친구들과의 약속을 나만의 초대장으로 시작하세요.
• 모임 분위기에 맞는 템플릿과 배경, 스티커, 글씨, 효과로 꾸미기
• 모임 이름, 날짜, 장소, 메시지 입력
• 카카오톡 또는 초대 링크로 친구에게 보내기
• 친구는 앱 설치나 로그인 없이 초대장 확인, 참석 응답, 댓글 남기기
• 초대장 만든 사람은 참석 현황 확인
• 스토리 이미지 저장 및 공유
• 카카오 로그인은 선택: 게스트로도 초대장 만들기
공유한 링크는 전달될 수 있으니 민감한 정보가 포함되지 않았는지 확인하세요.

## 제출 URL (2026-12-09 실제 HTTP 200 확인)
사이트 https://ssw3200-ops.github.io/nollewa/
개인정보처리방침 https://ssw3200-ops.github.io/nollewa/privacy.html
계정 삭제 https://ssw3200-ops.github.io/nollewa/delete-account.html
이용약관 https://ssw3200-ops.github.io/nollewa/terms.html
지원 이메일: 운영자가 실제 관리하는 메일 주소 확인 후 입력. 공개되는 연락처임에 유의.

## 심사자 접근 안내 초안
The app is a mobile invitation creator. Sign-in is optional for invitation creation. Select a party type, customize an invitation, enter the title/date/place, and choose to create a link without signing in. Open the resulting link in a browser to view the invitation and submit an RSVP or comment. Accept the community terms before posting. Kakao sign-in enables accessing one's own invitations on other devices. If the optional account-specific flow requires review, provide a dedicated working reviewer access method; do not supply the owner's credentials.
실제 심사 환경에서 로그인 선택, 게스트 흐름, 계정 삭제 경로 및 서버 정상 동작을 확인한 뒤 확정. 카카오 계정 기능을 심사자가 검증할 수 있도록 실제 접근 방법 별도 확인.

## 데이터 보안 설문 초안 (실제 네트워크와 SDK 설정 확인 전 제출 금지)
- 이름/닉네임, 사용자 ID, 선택 이메일 및 프로필 사진: 로그인 설정에 따라 수집. 계정 관리·앱 기능.
- 사진/동영상: 선택 업로드. 미리보기 이미지 포함. 앱 기능.
- 기타 사용자 생성 콘텐츠: 초대장 제목·메시지·장소·댓글·참석 여부·신고 내용. 앱 기능·안전.
- 위치: 직접 GPS 수집은 소스에서 확인되지 않음. 직접 입력한 장소/주소 및 지도 링크를 별도로 검토.
- 기기 또는 기타 ID: 브라우저 무작위 guest token, 인증 식별값. 앱 기능·보안.
- 앱 상호작용/진단/접속 로그: GitHub Pages, Supabase, Kakao, 외부 CDN 및 실제 Android 라이브러리 수집을 검토한 뒤 답변.
- 전송 암호화: HTTPS 확인 후 예. 저장 암호화나 독립 보안 인증을 임의로 주장하지 않음.
- 공유 여부: 공개 링크에 대한 사용자 주도 공유와 SDK·위탁처 데이터 전송을 구분하여 공식 정의에 따라 판단.
- 계정 삭제: 요청 페이지와 실제 DB·Storage·Auth 처리 실증 후 예 및 URL 입력.
- 광고: 현재 코드와 최종 AAB에 광고 SDK가 없는지 확인 후 아니요. 향후 광고 도입 시 변경.
- 콘텐츠 등급: 사용자 생성 콘텐츠, 온라인 상호작용, 사용자가 임의로 입력하는 초대장 정보/이미지 존재를 사실대로 답변. 목표 이용자는 성인 2030; 실제 대상 연령 설정은 이용약관과 일치시킬 것.

## 그래픽
- [그래픽 파일 묶음](https://github.com/ssw3200-ops/nollewa/actions/runs/48093674536): Artifacts → ggomo-store-screenshot-drafts.
- play-icon-512.png: 기존 브랜드 아이콘 512x512 PNG, 1 MiB 이하 검사 통과.
- play-feature-1024x500.jpg: 1024x500 JPEG, 실제 앱 초대장 화면 기반.
- 01~05 PNG: 홈, 편집, 템플릿, 초대장, 참석 응답. 데모 환경 실제 UI 캡처. 가상의 모임 정보를 사용했으며 실제 로그인·공유 흐름 캡처는 별도 확인 필요.
- 최종 업로드 전에 이미지 시각 검토 및 실제 Android 설치 화면과 일치 여부 확인.

## 비공개 테스트
15~20명 모집, 최소 12명 14일 연속 참여 유지. Google 계정 이메일을 비공개로 수집, 테스트 링크 발송, 실제 사용과 피드백 기록.
테스트 시나리오: 게스트 제작/카카오 로그인/공유/받은 사람 응답/댓글/사진 영상/작은 화면/오류 복구/신고·차단/삭제 요청. 실제 결함과 수정 내역을 기록하고 정식 접근 신청에 사실대로 사용. 14일 후 별도 심사.

## 공식 기준
https://support.google.com/googleplay/android-developer/answer/14151465
https://support.google.com/googleplay/android-developer/answer/10787469
https://support.google.com/googleplay/android-developer/answer/13327111
https://support.google.com/googleplay/android-developer/answer/9876937
https://support.google.com/googleplay/android-developer/answer/9866151

## 2026-12-09 최종 점검 기록
- 실제 공개 사이트·개인정보처리방침·약관·계정 삭제·신고 관리 URL HTTP 200.
- 공개 초대장 RPC 정상 응답, 존재하지 않는 초대장 null 반환.
- 비로그인 신고 관리·계정 삭제 요청·삭제 준비·관리자 Edge Function 접근 거부 확인.
- TWA 호스트 루트 assetlinks.json HTTP 404. 실제 Play 앱 서명 지문과 루트 호스트 등록 필요.
- [실제 공개 API 읽기 전용 검사](https://github.com/ssw3200-ops/nollewa/actions/runs/48093880199).
- 데이터 보안·콘텐츠 등급은 실제 SDK·인증 동작 및 지원 채널 확인 후 최종 확정. 계정 삭제 URL 도달 가능과 실제 사용자 계정·미디어 삭제 E2E는 구분한다.
