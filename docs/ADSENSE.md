# LETSUM AdSense 운영

2026-11-06 준비. 게시자 ca-pub-7515626837780401 (공개 식별자), 광고 단위 LETSUM_guide_bottom_responsive / 1602264730.


## 2026-12-05 활성화 확인

- AdSense의 letsum.app: 준비됨. ads.txt의 공개 게시자 행을 확인하고 ‘업데이트 확인’을 실행한 결과 Ads.txt 상태 ‘승인됨’ 확인.
- 계정에서 letsum.app의 자동 광고와 자동 최적화가 켜져 있던 것을 모두 끄고 ‘지금 변경사항 적용’으로 저장. 타 사이트 설정은 변경하지 않음.
- 기존 디스플레이 단위 LETSUM_guide_bottom_responsive / 1602264730 사용. 새 광고 단위를 중복 생성하지 않음.
- letsum.app만 대상으로 게시된 유럽 규정 메시지 확인: 영어 외 31개 언어, 동의·동의하지 않음·옵션 관리 제공. 개인정보 URL을 https://letsum.app/privacy.html로 바로잡고 다시 게시함.
- Google CMP가 메시지 적용 페이지에 제공하는 하단 철회 링크를 사용. 한국에서 진행한 점검이므로 EEA 실사용자의 지역별 동의 메시지 노출을 확인한 것은 아님.
- 개인정보처리방침의 ‘광고 비활성’ 문구를 현재 운영 범위로 갱신. 2026-11-06 사전 공지와 2026-11-13 이후 활성화 조건을 유지.
- 가이드 본문이 끝난 뒤, 푸터와 분리된 한 곳만 허용. ‘광고’ 표기, 상단 64px(모바일 48px) 여백. 표준 반응형 배너 크기는 모바일 320×100, 태블릿 468×60, 데스크톱 728×90이며 작은 화면에서는 본문 폭 이내로 제한.
- 크기 규칙은 Google의 공식 수정 예제에 따라 HTML 내부 미디어 쿼리로 지정. 광고가 들어올 공간을 먼저 확보하고 프레임 자르기·자동 새로고침·자체 클릭 추적은 하지 않음.

## 2026-12-05 주제 모음 하단 추가

- 운영자가 2안을 선택해 주제별 모음 35개 페이지 하단에 각 1개 배너를 추가함. `tools/state/adsense.json`에 실제 파일 이름을 명시하여 허용 목록을 관리한다.
- AdSense에서 별도 디스플레이 단위 `LETSUM_topics_bottom_responsive` / `9159031954`를 생성하고 저장 확인. 가이드 단위 `1602264730`과 성과를 분리한다.
- 목록·자주 묻는 질문·다른 목록 링크·이용조건 안내가 끝난 뒤, 푸터 앞에 배치한다. 상단 간격은 64px, 작은 화면은 48px. 문서당 한 번만 지연 로딩한다.
- 2안 적용 당시에는 홈의 주제 필터(`?topic=...`)나 검색 결과, 폰트 팝업, 개별 상세에 추가하지 않았다. 자동 광고·자동 최적화는 꺼진 상태를 유지한다.
- 개인정보처리방침의 광고 적용 범위를 가이드와 주제별 폰트 모음으로 갱신한다.

## 2026-12-05 개별 폰트 상세 하단 추가

- 운영자가 3안을 승인해 현재 등록된 정적 상세 페이지 2463개(한글 1368·영문 1045·딩벳 50)에 하단 배너를 각 1개 적용한다. 실제 카탈로그와 파일을 대조한 경로만 `placements`에 명시한다. 신규 등록 페이지는 허용 목록에 추가할 때부터 광고 대상이 된다.
- AdSense에서 `LETSUM_font_detail_bottom_responsive` / `4846262752`를 생성하고 저장했다. 가이드·주제 모음과 광고 단위를 분리해 성과를 확인한다.
- 라이선스·사양·관련 폰트·포함된 목록·저작권 안내가 모두 끝난 뒤, 푸터 앞에 둔다. 받기 버튼은 상단에 있고 광고와 콘텐츠 전체로 분리된다. 배너 상단 간격은 PC 64px, 모바일 48px다.
- 기존 가이드·주제 모음 배너와 자동 광고 꺼짐을 유지한다. 홈 검색 결과·카드·상세 팝업에는 추가하지 않는다. 로더의 지연 로딩·DNT/GPC·검색 매개변수·해시 제한을 그대로 적용한다.
- 개인정보처리방침의 실제 광고 범위에 개별 폰트 상세 페이지를 포함한다.
- 320px 화면에서 설치 이름 표가 문서 전체를 넓히던 기존 현상을 함께 보정했다. 351px 이하에서는 표 내부에 가로 스크롤을 둔다.

## 2026-12-05 PC 오른쪽 여백 추가

- 운영자가 4안을 승인해 기존 허용 페이지 2499개에 측면 광고 후보를 명시했다. `sidePlacements`에 경로별로 허용하며 홈·검색·팝업에는 추가하지 않는다.
- 별도 반응형 디스플레이 단위 `LETSUM_desktop_side_responsive` / `5771110425`를 생성했다. Google 공식 미디어 쿼리 예제에 따라 크기를 160×600으로 지정한다.
- 가이드(본문 860px)·폰트 상세(900px)는 화면 1360px 이상, 주제 모음(1280px)은 1760px 이상에서만 오른쪽에 표시한다. 본문 폭과 가운데 정렬은 바꾸지 않으며 본문 바깥 32px 간격을 둔다. 로더에서도 본문과 24px 이상 간격 및 화면 오른쪽 24px 여유를 재확인한다.
- 측면은 본문 시작 위치와 함께 스크롤된다. 고정·스티키·앵커·애니메이션 광고가 아니므로 본문·미리보기·헤더·푸터를 덮지 않는다. 짧은 문서에서도 최소 본문 높이를 확보한다.
- 모바일·좁은 창·확대 화면에서는 측면 공간을 없애고 요청하지 않는다. 각 광고는 inert template에 보관하다 실제 표시 가능한 위치가 화면에 접근할 때만 삽입·요청한다. 공유 Google 스크립트는 한 번만 로드하고 하단·측면은 각각 최대 한 번 요청한다. 창 크기를 바꾸어도 기존 광고는 새로고침하지 않는다.
- 기존 하단 3개 단위·자동 광고 꺼짐·승인/CMP/공지 시점·DNT/GPC·query/hash 제한을 유지한다. 개인정보처리방침의 위치 안내도 갱신한다.

## 배치 후보와 적용 순서

| 안 | 위치 | 기대 효과와 한계 | 현재 상태 |
| --- | --- | --- | --- |
| A | 라이선스 가이드 본문 끝, 푸터 위 | 긴 설명을 읽은 뒤 자연스럽게 노출. 핵심 검색·받기 동선과 분리되나 하단 도달자만 노출 | 1개 우선 적용 |
| B | 주제별 폰트 모음의 설명·목록 끝, 푸터 위 | 주제 탐색 방문까지 범위 확대. 카드·더 보기·다운로드와 여백 필요 | 35개 주제 페이지에 각 1개 적용 |
| C | 개별 폰트의 정적 상세 페이지 설명 끝 | 검색 유입 문서에 노출 가능. 미리보기·다운로드와 떨어져야 하며 팝업 안에는 배치하지 않음 | 2463개 상세 페이지에 각 1개 적용 |
| D | 가이드·주제 모음·폰트 상세의 PC 오른쪽 여백 | 기존 본문 폭 유지, 넓은 화면에서만 160×600 세로 배너 | 기존 허용 페이지 2499개에 PC 조건부 1개 적용 |

위 후보는 수익 실측 순위가 아니다. A·B·C·D를 서로 다른 광고 단위로 운영하고 14일간 페이지/기기별 도달·노출·RPM 및 핵심 기능 이용률을 비교한다. 각 위치를 확대할 때 별도 광고 단위를 사용해 성과를 구분한다.

## 현재 배포 구조

- tools/state/adsense.json이 승인 상태·광고 활성화·CMP 게시 여부·개인정보 공지 적용 시점·허용 페이지를 관리한다.
- build_adsense.js는 공개 페이지에 소유 확인용 메타를 넣고, 허용 목록에 있는 페이지에만 광고 영역과 로더를 추가한다. 광고가 꺼져 있으면 광고 스크립트·광고 영역을 생성하지 않는다.
- 승인 + CMP 게시 + 2026-11-13 00:00 KST 이후 + adsEnabled=true가 모두 필요하다. 날짜만 지나도 자동으로 켜지지 않는다.
- 메인 홈(index.html)은 목록 바깥 PC 여백에만 1개를 허용한다. 나머지 광고 대상은 guide.html, 명시한 주제 페이지 35개, 개별 폰트 상세 페이지 2463개의 하단 각 1개이며, 여백이 충분한 PC에 오른쪽 1개를 추가한다. 홈 검색 결과, 폰트 카드/다운로드 버튼, 상세 모달, 관리자, 로그인, 법적 안내, 필사 앱은 광고 대상이 아니다.
- localhost, 허용하지 않은 쿼리·해시, GPC 환경에서는 Google 광고를 요청하지 않는다. DNT는 아래의 2026-12-17 공지 기준을 따른다.
- 광고는 접근 시 지연 로딩한다. 광고 표시와 최소 높이로 콘텐츠와 분리한다. 광고 미충전 시 광고 프레임을 조작하거나 재요청하지 않는다.
- Google CMP는 계정에서 letsum.app만 선택해 게시해야 한다. 자체 동의 팝업은 Google 인증 CMP의 대체가 아니다.

## 승인 후 활성화 순서

1. 사이트 상태가 준비됨인지 확인한다. 심사 중이나 거절이면 siteApproved를 켜지 않는다.
2. Google 개인정보 보호 및 메시지에서 letsum.app의 유럽 규정 메시지와 개인정보 URL을 확인한다. 동의·거부·옵션 관리, 철회 경로와 적용 지역을 확인한다. 타 사이트의 설정은 바꾸지 않는다.
3. 11월 13일 이후 현재형 개인정보처리방침(광고 활성화 범위와 실제 CMP 설정 포함)을 갱신한다. 기존 '현재 광고 비활성' 공지와 9항도 갱신해야 한다.
4. config의 siteApproved, cmpPublished, adsEnabled를 사실에 맞춰 변경하고 빌드/검증/배포한다. 자동 광고는 계속 끈다.
5. 실제 광고를 클릭하지 않고 모바일·데스크톱에서 표시, 거부·재동의, 버튼과 간격, CLS, 오류, 미충전 상태를 점검한다. 로컬 레이아웃 검증에서는 Google 광고 요청을 보내지 않는다.

## 운영과 최적화

다음 14일은 현재 다섯 배치 유형을 유지하고 광고 단위·날짜·기기별 페이지뷰·예상 수입·페이지 RPM·광고 노출·조회 가능 노출률을 AdSense에서 비교한다. 자체 방문 통계와 Google 집계 정의는 달라 합산하지 않는다. 적은 표본의 CTR 변화로 성공을 단정하지 않는다.

모바일 레이아웃 이동(CLS 목표 0.1 이하), 페이지 속도(LCP 목표 2.5초 이하), 폰트 검색/공식 배포처 이동 이용률을 함께 본다. 광고 RPM 상승과 핵심 이용률 하락을 함께 평가한다. 배치는 한 번에 하나만 변경한다. 초기 전면/앵커/자동 인페이지 광고는 사용하지 않는다.

관리자·운영자는 자기 광고를 클릭하지 않는다. 광고 클릭 유도, 다운로드 버튼처럼 보이는 디자인, 보상 제공, 자동 새로고침을 하지 않는다. 부정 트래픽/정책 경고가 있으면 관리자 > 광고 배너 > 광고 전체 즉시 중지로 저장한다. 다음 페이지 접속부터 적용된다. 빌드 단계의 adsEnabled=false도 비상 차단 수단으로 유지한다. 수입이나 승인 시점을 보장하지 않는다.

## 구현 검증

- `node tools/check_adsense.cjs`: 전체 경로 허용 목록·기존 하단 슬롯·빌드 멱등성·승인/개인정보 게이트·모바일 측면 무요청·단위별 한 번 요청·본문/화면 경계 검사를 확인한다.
- 로컬 브라우저: 폰트 1920/1360/1359/390/320px, 가이드 1360px, 주제 모음 1920/1760/1759/390/320px에서 본문 폭 유지와 가로 넘침 없음 확인.

## 공식 참고

- https://support.google.com/adsense/answer/9183363?hl=en
- https://support.google.com/adsense/answer/10959060?hl=en
- https://support.google.com/adsense/answer/7584263?hl=ko
- https://support.google.com/adsense/answer/7299563?hl=ko
- https://support.google.com/adsense/answer/1346295?hl=ko
- https://support.google.com/adsense/answer/13554116?hl=ko

- https://support.google.com/adsense/answer/1354736?hl=en


## 2026-12-05 관리자 광고 배너 제어

- `/admin.html#ads`: 전체 중지, 위치별 사용/슬롯 ID, PC·모바일, 측면 좌·우/크기/간격/최소 화면 폭, 하단 크기·간격, 한국 시간 운영 예약, 정확한 페이지 제외, 광고 없는 배치 미리보기, JSON 백업·가져오기, 이전 10개 설정 복원.
- 저장하면 재배포 없이 다음 페이지 접속/새로고침부터 적용한다. 이미 표시된 광고를 자동 새로고침하거나 클릭을 수집하지 않는다. 예약도 페이지를 열 때와 아직 요청하지 않은 단위를 표시할 때 확인한다.
- D1의 기존 `settings` 테이블 `ad_settings_v1`에 설정과 이전 10개를 저장한다. 새 마이그레이션·유료 서비스·추가 사용자 정보 없음. `/api/admin/ad-settings`는 기존 관리자 인증 + 같은 출처 JSON POST + 엄격한 값 검증 + revision 비교로 저장한다. 동시 변경 충돌은 409로 거부한다.
- `/api/ad-settings`는 현 설정만 공개한다. 변경 이력/관리자 인증 정보는 공개하지 않는다. 공개 publisher/slot은 광고 요청에 원래 필요한 값이다. API는 no-store, 페이지당 한 번 조회하며 실패·잘못된 값·시간 초과 시 광고를 요청하지 않는다.
- 초기 D1 값이 없으면 기존 승인된 4개 배치와 동일한 기본값을 쓴다. 공유 스키마는 `html/js/ad-settings.js`, API는 `worker/src/ad-settings.js`, 관리자 UI는 `html/js/admin-ads.js`. 공유 스키마 변경도 Worker 배포 workflow를 실행한다.
- 빌드의 승인/CMP/공지 게이트와 명시적 페이지 허용 목록은 유지한다. 관리자에서 이를 넘어 팝업·미허용 페이지 등에 광고를 넣거나 스크립트를 입력할 수 없다. 자동 광고는 Google 계정에서 계속 끈다.
- 본문 폭 + 광고 폭 + 양쪽 안전 여백으로 최소 화면 폭을 계산하고, 렌더링된 좌표를 한 번 더 검사한다. 측면 광고는 본문과 함께 스크롤한다. 같은 광고를 resize/intersection으로 재요청하지 않는다.
- 광고 단위 생성·자동 광고·Google CMP·차단 목록·수익/노출 집계·Google ads.txt 인식 상태는 AdSense에서 제어한다. 관리자에는 해당 바로가기를 제공한다. 승인/CMP 체크는 운영자가 확인한 사실을 기록하며 Google 상태를 자동 검증한 것으로 표시하지 않는다.
- 검증: `node --test worker/tests/ad-settings.test.mjs tools/ad-loader.test.mjs`, `node tools/check_adsense.cjs`, `python3 -I tools/validate.py`.

## 2026-12-05 관리자 광고 성과 조회

- 관리자 광고 배너 상단 `광고 성과`: Google 읽기 전용 연결, 오늘/어제/최근 완료 7일·28일/이번 달/직접 지정(최대 93일), 직전 동일 기간 비교, 위치별 노출·클릭·CTR·예상 수익·노출 RPM, 일별 추이, CSV.
- Google Identity Services 토큰 모델 + AdSense Management API v2. `adsense.readonly`만 요청하고 `include_granted_scopes:false`. 토큰은 모듈의 메모리에만 보관하며 서버/URL/브라우저 저장소/로그에 기록하지 않는다. 보고서도 관리자 탭 메모리에만 5분 캐시(최대 12기간)하며 연결 해제/pagehide 시 지운다. 새로고침·만료 시 운영자가 다시 연결한다. 일반 방문자 코드에는 이 모듈을 로드하지 않는다.
- `GET /api/admin/ad-report-config`는 기존 관리자 인증 뒤 공개 OAuth client ID만 no-store로 반환한다. `ADSENSE_REPORT_CLIENT_ID`가 있으면 우선, 아니면 기존 `GOOGLE_CLIENT_ID`. 비밀 값과 보고서·토큰은 서버에 전달하지 않는다. Google API 호출은 브라우저에서 고정된 letsum 게시자 계정으로 GET만 수행한다.
- 최초 설정: letsum Google Cloud 프로젝트에서 AdSense Management API 사용 설정 → 해당 웹 OAuth 클라이언트의 JavaScript 원본에 `https://letsum.app` 추가 → 관리자에서 AdSense 운영 계정으로 연결해 읽기 권한 동의. 기존 로그인 리디렉션·클라이언트 비밀·광고 게재 설정은 바꾸지 않는다. 신규 조회 권한 동의는 운영자 확인 후 진행한다.
- Google `Account.timeZone.id` 기준 날짜이며 통화는 보고서 `ESTIMATED_EARNINGS` 헤더의 `currencyCode`를 사용한다. 기본값은 어제까지 7일. Google이 반환한 최신 행 날짜·실제 응답 기간·조회 시각·경고를 표시한다. 당일·최근 수익은 조정될 수 있으며 지급 확정액이 아니다.
- 필터는 `DOMAIN_CODE==letsum.app` 및 해당 `AD_CLIENT_ID`. `DATE, AD_UNIT_ID, AD_UNIT_NAME`별 `IMPRESSIONS, CLICKS, ESTIMATED_EARNINGS`를 조회한다. 티스토리 등 다른 도메인을 합산하지 않는다. 실제 API 광고 단위 `reportingDimensionId`와 슬롯을 정확히 연결하며 이름 유사 매칭을 하지 않는다. 현재·최근 10개 설정·최초 배치 ID를 대조하고 ID 공유/위치 변경은 별도 합산 행으로 표시한다. 측면 광고의 여러 페이지 그룹은 동일 단위여서 하나로 집계된다.
- 누락·실패·집계 행 없음은 `—`로 표시한다. 응답이 잘리면 기간 축소 안내 후 중단하며 일부만 총합으로 표시하지 않는다. 클릭은 사이트에서 별도 감지하지 않고 Google의 공식 클릭 집계를 사용한다. CSV는 스프레드시트 수식 실행 문자를 무력화한다.
- 검증: `node --test tools/ad-report.test.mjs worker/tests/ad-settings.test.mjs tools/ad-loader.test.mjs`, `python3 -I tools/validate.py`.
- 공식 문서: https://developers.google.com/identity/oauth2/web/guides/use-token-model , https://developers.google.com/adsense/management/reference/rest/v2/accounts.reports/generate , https://developers.google.com/adsense/management/metrics-dimensions


## 2026-12-05 메인 홈 PC 여백 추가

- `LETSUM_home_side_responsive` / `1031974978`를 별도 디스플레이 단위로 생성했다. 한글 홈 `/`와 `/index.html`만 대상이며 영문·다국어·딩벳 페이지에 복제하지 않는다. 성과 화면에서도 홈과 기존 본문 측면 단위를 구분한다.
- 홈 폰트 목록 `.wrap.body` 바깥 왼쪽 32px, 목록 시작부터 44px 아래에 160×600으로 배치한다. 화면 1760px 이상에서만 요청하고 실제 좌표로 콘텐츠와 24px, 화면 가장자리와 24px 여유를 재확인한다. 본문 최대 폭 1280px·검색창·히어로·미리보기 크기는 유지한다. 광고는 본문과 함께 스크롤한다. 기존 오른쪽 고요서가 도서 안내와 겹치지 않도록 기본은 왼쪽이며, 위치를 바꿔 기존 위젯과 충돌하면 광고를 숨기고 요청하지 않는다.
- 검색어 입력·query/hash 탐색·상세/비교/보관함 팝업이 열리면 홈 광고를 숨긴다. 검색을 지우거나 닫으면 같은 광고가 다시 보일 수 있으나 단위 재요청/자동 새로고침은 하지 않는다. 모바일과 좁은 PC에서는 광고 템플릿을 활성화하지 않고 Google 스크립트도 요청하지 않는다.
- 관리자 `광고 배너 → 메인 홈 PC 옆 여백`에서 사용 여부·단위 ID·좌/우·배너 크기·간격·시작 여백·최소 화면 폭을 독립 제어한다. 전체 중지·예약·제외 주소·미리보기·백업/복원에도 포함한다. `/`와 `/index.html` 제외는 같은 홈으로 처리한다.
- 스키마 2는 기존 스키마 1의 설정/백업을 보존하면서 홈을 꺼진 값으로 이관한다. 운영자가 배포 후 관리자에서 홈만 활성화한다. D1 키와 테이블은 유지하며 이전 관리자 화면의 스키마 1 저장은 새로고침 안내와 함께 거부해 새 설정 유실을 막는다.
- 검증: `node --test tools/ad-loader.test.mjs worker/tests/ad-settings.test.mjs tools/ad-report.test.mjs`, `node tools/check_adsense.cjs`, `python3 -I tools/validate.py`. 광고를 클릭하지 않고 데스크톱 안전 간격·모바일 무요청·검색 및 팝업 숨김을 확인한다.


## 2026-12-05 영문·다국어 PC 여백 광고 확장

- 영문 `/en/`(및 `/en/index.html`)은 `LETSUM_english_side_responsive` / `3038804174`, 다국어 `/multilingual/`(및 `/multilingual/index.html`)은 `LETSUM_multilingual_side_responsive` / `6885890708`를 각각 사용한다. 하단 광고는 추가하지 않는다.
- 관리자에서 한글 홈·영문·다국어 각각 사용 여부, 광고 단위, 좌우 위치, 크기, 본문 간격, 시작 여백, 최소 화면 폭을 제어한다. 세 위치의 성과도 별도 광고 단위로 구분한다.
- 기본 왼쪽 160×600, 본문 간격 32px, 최소 화면 폭 1760px. 실제 본문/화면 경계·도서 위젯과 겹치면 요청하지 않는다. 300px 배너는 최소 2016px이 필요하다.
- 검색 입력, URL 검색 매개변수·해시, 상세·비교 팝업 중 숨김. 다국어의 native dialog 열기/닫기도 감지한다. 창 크기 변경이나 팝업 종료가 광고를 다시 요청하지 않는다. 자동 광고 설정은 변경하지 않는다.
- 스키마 3은 기존 1·2 설정과 백업을 읽고 이전 위치 설정을 유지한다. 새 두 위치는 기본 OFF이고 관리자에서 운영자가 활성화한다. 구버전 관리자 저장은 새 필드 유실 방지를 위해 거부한다.

## 2026-12-05 Chrome DNT diagnosis and normal-zoom listing rails

- Native Chrome Network showed the loader (200) but no settings request. The browser's DNT signal was 1, which stopped the loader before any Google request. An automation-only ERR_BLOCKED_BY_CLIENT was not evidence of a normal-page extension block.
- At the time of this diagnosis both signals stopped ads by default. See the 2026-12-17 update for DNT. Admin advertising now exposes browser width and these signals, plus an explicit, local-only non-personalized advertising choice. GPC and Google's CMP are never bypassed. The choice can be revoked in the same UI; public pages apply changes on reload. NPA is set before loading Google's script.
- Home/English/multilingual lists reserve symmetric ad gutters and adapt their container, keeping text sizes and a minimum 960px content width. 160px ads with a 32px gap require 1416px usable viewport; default admin minimum is 1400px. Larger ads and custom gaps automatically raise the safety threshold. Saved settings are not silently overwritten.
- Search, URL filters, dialogs, book-widget collision checks, mobile hiding, and once-per-unit lazy requests remain in effect. Admin preview uses the same geometry as the public loader.
- Verification: 29 automated checks passed; local 1440/1600/1920/390 layouts have no horizontal overflow, at least 24px screen clearance and a 32px content gap. Live browser evidence is recorded separately under /Volumes/AI_dev/web/output/ad-visibility-repair-20261205/.


## 2026-12-05 관리자 2주 광고 관찰 대시보드

- 광고 배너의 성과 영역 상단에서 2026-12-06~12-19 KST 관찰 진행률, 실제 Google 집계 일수, 노출·클릭·예상 수익, 점검할 위치·판단 보류 위치를 함께 표시한다. 12/14 중간 점검, 12/21 비교 보고 일정을 표시한다. 12/05는 설정·검증 참고값이며 관찰 일수와 주간 비교에서 제외한다.
- 일반 기간별 보고서와 별도로 고정된 관찰 기간 중 완료된 날짜만 조회한다. 2주 종료 후에도 같은 두 주를 유지한다. 당일만 있는 시작 전에는 참고 표시, 첫 관찰일에는 완료일 없음으로 표시하며 가짜 0 집계를 만들지 않는다.
- 각 위치의 첫째·둘째 주 노출 및 RPM, 상태와 다음 조치를 표시한다. 기본은 점검 우선 정렬, 위치 순서·노출순 전환 가능. 각 주 1,000회 이상 노출과 집계 행 5일 이상, 두 주 완료, 양수 기준 RPM을 충족할 때만 같은 위치의 RPM 증감을 계산한다. 20% 이상 하락은 검토 대상으로 표시한다. 이는 운영 점검 기준이며 통계적 유의성·실험 승자 기준이 아니다.
- 3일 이상 완료 후에도 행이 없는 위치는 노출 확인 필요로 분류하지만 장애나 0회로 단정하지 않는다. 설정 변경 이력, 공유·미연결 광고 단위, Google 경고·기간 불일치가 있으면 자동 판단을 보류한다. 수익이 반올림으로 0에 보이는 혼동을 줄이기 위해 관찰 표는 비KRW 통화 최대 소수 4자리로 표시한다.
- 기존 읽기 전용 권한·탭 메모리만 사용한다. 서버/브라우저 저장소에 수익이나 토큰을 추가 저장하지 않는다. 관찰 데이터는 최대 5분 메모리 캐시, 로그아웃이 아닌 이 화면 연결 해제·pagehide 시 함께 제거. 연결 오류·만료에는 기존 수치를 성공 상태로 남기지 않는다. 광고 설정을 저장하면 조회 자료를 무효화한다.
- 자동 광고·자동 최적화·배치·광고 요청 동작은 변경하지 않는다. 외부 유료 서비스·서버 작업·DB 변경 없음. 브라우저 표시 조건 안내는 성과 아래 접힌 영역으로 옮긴다.
- 검증: tools/ad-observation.test.mjs (한국 시간 날짜 경계·미집계·부분 주·적은 표본·RPM 감소·설정 변경·공유 단위·API 경고) 및 기존 광고 검사.


## 2026-12-05 목록 광고 우측 통일 · 관찰 시작 전 변경

- 운영자 요청으로 고요서가 출간 도서 측면 배너를 비활성화한다. 원본 홈의 `bookRail`·`books.js` 연결을 제거하고 영문·딩벳 생성 페이지에도 반영한다. 배너 소스와 책 이미지는 보존하며 푸터의 고요서가 사이트 링크는 유지한다.
- 한글·영문·다국어 목록의 기존 세로 광고 단위를 그대로 사용해 관리자에서 위치만 `right`로 저장한다. 광고 개수·160×600 크기·본문 간격 32px·최소 안전 폭 1416px는 유지한다. 기존 가이드·주제·폰트 상세 광고는 그대로 둔다.
- 검색·팝업·좁은 화면에서는 기존 표시 제한을 유지한다. 우측 광고와 본문 및 화면 경계를 실제 브라우저에서 확인한다. 책 배너와의 충돌 방지 로직도 삭제하지 않는다.
- 12/06–12/19 관찰 시작 전 변경이다. 12/05 설정·검증 집계는 관찰에서 제외하며 오른쪽 배치를 시작 기준으로 기록한다. 좌·우 이동 자체가 수익 개선을 보장하는 것은 아니다.

## 2026-12-12 목록 인피드 광고

- 한글·영문·다국어·딩벳은 피드 보기, 로고·캐릭터는 카드 보기에서 보이는 콘텐츠 8개 뒤마다 인피드 단위 한 개를 배치한다. 더 보기는 앞의 개수를 이어서 센다. 상세·가이드·목록 보기와 아이콘 보기에는 인피드 단위를 넣지 않는다.
- 전용 슬롯과 상단 이미지형 레이아웃 키는 html/js/feed-settings.js에 있다. 관리자의 광고 배너 → 인피드 광고에서 전체 사용, 간격, 메뉴별 사용, PC·모바일, 동일 템플릿의 슬롯 ID를 설정한다. 위치별 보고서는 AdSense의 보고 차원 ID로 매핑한다. 12월 6일 시작한 기존 관찰과 분리하고 첫 완전한 14일인 12월 13~26일을 비교한다.
- 기존 광고 설정과 동일한 D1 행의 feed 항목을 사용한다. 이전 설정에 해당 항목이 없으면 승인된 6개 기본값을 읽고, 기존 관리자 탭에서 저장할 때도 현재 인피드 설정을 보존한다. 광고 전체 중지, 승인, 공지, CMP, 운영 기간 및 브라우저 개인정보 선택이 우선한다.
- 활성화된 목록에서 화면 위아래 800px 이내에 들어온 자리마다 한 번 요청한다. 광고 스크립트는 측면 배너와 공유한다. 한 칸이 250px보다 좁으면 두 칸을 쓰고 폭이 부족하면 요청하지 않는다. 위치 확인은 광고 카드 전체를 기준으로 하고 스크롤과 크기 변경 시 요청 전인 자리만 재검사한다.
- 광고 간격은 콘텐츠 기준이며 노출 보장 수량과 다르다. Google의 unfilled, 로드 오류, 10초 무응답은 해당 자리를 접는다. 늦게 filled가 도착하면 원래 위치에 복구한다. unfill-optimized는 Google이 대체 내용을 관리하는 상태다. data-adsbygoogle-status만으로 노출 여부를 판단하지 않는다.
- 더 보기의 개수는 광고를 제외한 실제 항목 수다. 열 수와 광고 상태에 맞춰 정렬된 다음 결과부터 이어 붙이되 자동으로 다음 광고 경계를 넘지 않는다. 남은 자료가 모자라거나 광고 경계에 닿으면 마지막 줄의 일반 카드 폭을 조절한다. 좁은 화면의 두 칸짜리 광고 앞도 같은 방식으로 정리한다. 측면 광고 및 개별 광고를 새로고침하거나 클릭을 자체 수집하지 않는다.
- 목록만 갱신할 때는 node tools/build_logos.mjs --listing-only 및 node tools/build_mascots.mjs --listing-only 를 사용한다. 카탈로그 데이터가 바뀌면 원래의 전체 빌드 절차를 따른다.
- node tools/check_adsense.cjs 와 node --test tools/ad-*.test.mjs tools/feed-ads.test.mjs worker/tests/*.test.mjs 로 검사한다. 배포 후 API의 feed 값과 여섯 목록의 data-ls-feed, 실제 광고의 data-ad-status를 구분해 점검한다.

## 2026-12-15 유입 경로·광고 미배정·관리자 진단

- 공개 주소의 srsltid, gclid, UTM 등 알려진 유입 매개변수와 한국어·영어 화면 설정(ui=ko, ui=en)은 배너 노출을 막지 않는다. 그 외 매개변수, 검색 중인 목록의 측면, 공유 도구, 대화상자와 개인정보 설정에 따른 제한은 유지한다.
- 공개 폰트 상세와 주제·용도별 모음은 빌드 시 대상 목록과 페이지의 대표 주소 및 템플릿을 확인한다. 신규 모음은 주제별 모음의 설정과 광고 단위를 함께 쓴다. 관리자에서 개별 경로를 제외할 수 있다.
- 설정 조회는 일시적인 통신 실패나 502·503·504일 때 한 번만 재시도한다. 각 광고 칸은 크기 변화와 화면 복귀 후에도 한 번만 요청한다. 광고를 자동 새로고침하지 않는다.
- Google의 data-ad-status가 unfilled인 동안에만 렛섬 추천을 표시한다. filled 또는 unfill-optimized이면 원래 Google 영역을 유지한다. 응답이 15초간 없거나 로딩이 실패하면 빈 영역을 접고 이후 상태가 도착하면 다시 표시한다.
- 관리자 광고 배너에서 Google 읽기 전용 보고서의 요청·일치·게재율과 렛섬의 브라우저 진단을 구분한다. 지원되지 않는 지표는 공란으로 남긴다. 정책 센터 조회는 별도 버튼으로 요청하며 차단 설정과 자동 광고는 변경하지 않는다.
- 브라우저 진단은 위치와 결과별 횟수만 집계한다. URL, 검색어, 클릭, 광고 내용은 보내지 않는다. DNT·GPC 신호가 있으면 보내지 않는다. 차단·통신 실패로 일부 누락될 수 있고 지연 후 정상 응답은 지연과 결과 양쪽에 기록된다. 관리자 조회 기간은 한국 시간 기준 1·7·28일이며 일별 집계는 매일 정리한다.

## 2026-12-17 DNT 광고 기본값 변경 공지

- 개인정보처리방침 제12항에 따라 12월 17일에 공지하고 2026-12-25 00:00 KST부터 적용한다. 그전에는 기존 기기에서 직접 선택한 경우만 DNT 중지를 해제한다.
- 적용 시점 이후 DNT가 켜져 있으면 저장소 접근 여부와 관계없이 첫 요청 전에 `requestNonPersonalizedAds=1`을 설정한다. 사용자 선택을 자동 저장하지 않는다. 측면·하단·인피드 모두 같은 요청 함수를 쓴다.
- GPC는 광고 요청을 중단한다. DNT 또는 GPC에서 렛섬 광고 진단은 계속 끈다. 전역 광고 중지와 Google 동의 절차는 유지한다. 공지 시점 전환을 위해 전체 광고 설정의 `privacyEffectiveAt`을 변경하지 않는다.
- [Google AdSense 비개인화 요청 방법](https://support.google.com/adsense/answer/9042142?hl=ko) · [비개인화 광고의 쿠키 사용과 동의](https://support.google.com/adsense/answer/9007336?hl=ko)
