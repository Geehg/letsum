# 렛섬 원본 서버의 Googlebot 방문 집계

이 감시기는 Cloudflare를 거쳐 렛섬 NAS에 도착한 요청을 한국 시간 기준으로 집계한다. 검색 콘솔의 URL 검사 결과, Googlebot의 실제 방문, 검색 노출은 각각 별도 지표다. CDN이 직접 응답한 요청과 NAS에 도달하기 전에 차단된 요청은 관측할 수 없다.

## 수집 방식과 범위

- [Nginx 설정 조각](../../nginx/default.conf)은 HTTP 영역에서 기존 로그 설정과 함께 처리된다. Googlebot, 이미지·동영상·뉴스 크롤러, Google의 실제 URL 검사 도구, 두 종류의 렛섬 상태 확인만 선택한다. 검색어·URL 쿼리·리퍼러·쿠키·전체 User-Agent를 전송하지 않는다. 기존 컨테이너의 표준 로그 정책은 건드리지 않는다.
- Nginx는 선택한 요청의 상태 및 최소 확인 정보를 Docker 내부 브리지를 통해 전송한다. 수집기는 172.17.0.1의 UDP 18517에만 바인딩하고, 실행 중인 letsum-web 컨테이너에서 오는 패킷만 읽는다. 다른 호스트나 인터넷에 포트를 개방하지 않는다. HTTP 응답 시점, Nginx의 임의 요청 식별자, 경로 및 분류 정보가 유효하지 않으면 폐기한다. 동일한 요청 식별자는 짧은 시간 동안 메모리에서 중복 제거한다.
- [Google의 안내](https://developers.google.com/search/docs/crawling-indexing/verifying-googlebot)에 따라 [공식 일반 크롤러 IP 목록](https://developers.google.com/static/crawling/ipranges/common-crawlers.json)을 TLS로 읽고 12시간마다 다시 확인한다. 실패하면 15분 후 재시도하고, 검증 자료가 24시간 이상 경과하면 확인된 집계에서 제외한다. [Cloudflare 전달 헤더](https://developers.cloudflare.com/fundamentals/reference/http-headers/)의 연결 주소를 메모리에서만 비교한다. 원본 IP, 개별 요청 ID, 헤더는 감시기의 디스크 파일에 남기지 않는다. 요청 경로는 공개 사이트맵에 실린 주소만 저장한다.
- `sources.googlebot`은 일반 Googlebot 표기, 공식 네트워크 일치, CF-Ray 형식, 통신 경로를 모두 확인한 경우다. `media`와 `inspection`은 같은 기준으로 분리한다. `unconfirmed`에는 헤더·출발 경로·대역·갱신 시각 검증이 부족한 요청을 별도 집계한다. 브리지 경유 건수는 `peer.gateway`, 직접 터널 건수는 `peer.tunnel`에 기록한다. 공유 브리지나 내부 프록시를 통해 헤더를 조작한 요청을 완전히 배제할 수 없으므로 인증 또는 접근 제어 수단으로 쓸 수 없다. 후속 점검에서는 Search Console의 크롤링 통계도 비교한다.
- 원본 서버와 수집기 사이의 UDP는 전달을 보장하지 않는다. 통신 장애, 수집기 중단, 새로운 컨테이너 IP, 수신 버퍼 초과가 있으면 건수가 적게 보일 수 있다. 수집기에 요청이 없을 때도 기존 90초 감시기의 `/ads.txt` 점검을 별도 심박 신호로 받는다. 사용자 조회나 수집기 시험 요청은 Googlebot 지표에 들어가지 않는다.

## 설치 및 변경 절차

1. NAS 관리 계정의 전용 비공개 폴더 `$HOME/.local/letsum-crawl-meter/`를 소유자 전용 권한 0700으로 만든다. [meter.py](meter.py)와 [ensure.sh](ensure.sh)만 여기에 설치한다. 테스트용 파일 또는 개발 폴더는 올리지 않는다. Python 3.8 이상과 Docker 정보 조회 권한이 필요하다. 계정 비밀값과 Docker 소켓 마운트는 필요하지 않다.
2. 해당 폴더에서 `/usr/bin/python3 -I -B meter.py --preflight`로 NAS에서 읽을 수 있는 사이트맵 수, 최초 등록일 자료 수, 터널과 웹 서버의 주소 확인, Google의 네트워크 목록 수신을 확인한다. `/bin/sh ensure.sh`로 수집기를 시작한다. 이 단계에서 receiving이 false인 것은 새 설정으로 요청을 받지 않았기 때문이다.
3. 저장소 [기본 설정](../../nginx/default.conf)에서 `# <<< ai-bots` 뒤에 있는 LETSUM origin crawl meter 블록을 사용한다. 기존 Nginx HTTP 레벨의 접근 로그와 같은 위치여야 한다. 별도 설정으로 구문 검사하고 실행 중인 원본 설정의 해시와 마운트를 확인한다. 운영 중인 단일 파일 마운트라면 전용 감시기의 유지보수 플래그를 사용하고 원본 백업을 보관한다. 원본 파일의 inode를 유지하는 배포 방식으로 내용을 반영해 컨테이너 안팎 해시가 일치하는지 확인한다. 컨테이너를 재시작하지 않는다. `nginx -t` 통과 후 `nginx -s reload`로 반영한다. 오류가 생기면 기존 설정으로 복원하고, 명령이 시간 초과한 경우 상태 확인 전 후속 재시작 명령을 보내지 않는다.
4. 로컬에서 `curl -fsS -A LETSUM-Origin-Check/1 -H 'Host: letsum.app' http://127.0.0.1:8516/ads.txt -o /dev/null`로 전달을 검사한다. 외부에서 `curl -fsS -A LETSUM-CrawlCheck/1 "https://letsum.app/robots.txt?meter-check=$(date +%s)" -o /dev/null`로 프록시 경로를 확인한다. 정상 응답과 `--status`에서 last_pulse 및 last_probe 갱신을 모두 확인한다. 상태 저장에는 최대 약 17초가 걸릴 수 있다. 이후 별도 조작 없이 기존 감시기 요청으로 last_pulse가 계속 갱신되는지도 확인한다. 사이트와 유지보수 플래그를 원상태로 돌린다.
5. 기존 운영 점검 절차에 `/bin/sh ensure.sh`를 포함한다. 같은 수집기 프로세스가 실행 중이면 다시 시작하지 않는다. NAS 재부팅 후 기존 운영 점검이 실행되는 시점에 수집기를 다시 시작할 수 있다. 이 폴더에 스크립트를 설치하는 것만으로 DSM 부팅 작업이 등록되지는 않는다.

## NAS 권한과 재부팅 후 자동 복구

최초 설치 및 복구 시 수집기를 실행할 NAS 계정으로 아래 명령을 실행한다. DSM에서 새로 생성한 디렉터리에도 상위 권한이 상속될 수 있어 작업 폴더와 `run` 양쪽을 확인한다. 두 디렉터리의 소유자가 현재 계정인지, 둘 다 `drwx------`인지 확인한다. 다른 계정 소유이거나 심볼릭 링크이면 중지하고 경로와 설치 계정을 확인한다. 웹 서비스 폴더와 다른 운영 폴더의 권한은 변경하지 않는다.

```sh
set -eu
umask 077
cd "$HOME/.local/letsum-crawl-meter"
mkdir -p run
test ! -L run
chmod 700 . run
ls -ld . run
/usr/bin/python3 -I -B meter.py --preflight
/bin/sh ensure.sh
```

DSM 작업 스케줄러에서 설치 계정으로 5분마다 아래 작업을 실행하도록 등록한다. 기존 5분 간격 운영 점검이 있다면 그곳에서 한 번만 호출한다. 재부팅 직후 브리지가 준비되지 않아도 다음 주기에 다시 시도한다. `DISABLED`가 있으면 의도적 중지 상태를 유지한다. 정상 수신 중에는 프로세스 잠금을 확인한 뒤 상태만 읽는다. 서버 재부팅과 컨테이너 재시작은 복구 절차에 포함하지 않는다.

```sh
set -eu
cd "$HOME/.local/letsum-crawl-meter"
if [ -e DISABLED ]; then echo "crawl meter disabled"; exit 0; fi
/bin/sh ensure.sh
/usr/bin/python3 -I -B meter.py --status | /usr/bin/python3 -I -B -c '
import json,sys
s=json.load(sys.stdin)
bad=[key for key in ("active","receiving","ranges_valid") if not s.get(key)]
if bad:
    print("수집기 상태 확인 필요", ", ".join(bad))
    sys.exit(1)
'
```

## 결측 감지와 확인 순서

1. 작업이 실패하면 다음 한 주기의 결과와 함께 확인한다. 최초 시작 직후에는 90초 간격 점검과 상태 저장까지 약 2분이 필요할 수 있다. 두 주기 연속으로 상태가 나쁘거나 작업 자체가 실행되지 않으면 해당 구간은 결측 가능 구간으로 기록한다. 예약 실행 시각과 종료 코드는 DSM 작업 결과에서 확인한다.
2. `active=false`는 160초 이내에 상태 저장이 없었다는 의미다. 설치 계정, 권한, `launcher.log`, `--running`과 `--preflight`를 확인한다. 실행 중인 수집기가 없고 정상 사전 검사를 통과했다면 `/bin/sh ensure.sh`를 실행한다.
3. `receiving=false`는 6분 동안 심박 신호를 받지 못한 상태다. 기존 감시기와 유지보수 플래그를 확인하고 설치 4단계의 내부 및 외부 점검을 시행한다. 내부 점검 후 약 17초 뒤 `last_pulse`가 갱신되면 감시기 예약을 확인한다. 갱신되지 않으면 브리지 경로, Nginx 설정, 컨테이너 주소 변경을 확인한다. 수신기만 다시 시작해야 한다면 아래 중지 절차를 따른다.
4. `ranges_valid=false`는 공식 대역을 검증할 수 없는 상태다. NAS 시각, DNS, Google 공식 주소의 HTTPS 응답과 `--preflight`를 확인한다. 검증 실패 건은 `unconfirmed`에 남기고 Googlebot 방문으로 간주하지 않는다. `catalog=retry`가 지속되면 사이트맵과 최초 등록일 파일의 형식 및 읽기 권한도 확인한다.
5. 매일 한국 시각 기준 전날의 `minutes`, `pulses`와 `no observation`을 점검한다. 24시간 관측 시 이론상 약 1,440분 및 960회이며 실행 간격과 시각 경계에 따라 차이가 난다. 설치 첫날과 오늘은 경과 시간만 비교한다. 누락된 구간은 0건으로 계산하거나 추정치로 채우지 않는다. 수신 재개 후 이전 구간의 요청을 복원할 수 없으므로 정확한 날짜별 비교에서 제외한다.

## 운영자가 확인할 내용

NAS의 위 비공개 폴더에서 아래 명령을 사용한다.

```sh
/usr/bin/python3 -I -B meter.py --status
/usr/bin/python3 -I -B meter.py --report --days 7
```

- 상태의 `active`는 수집기의 최신 상태 저장, `ranges_valid`는 검증 자료의 유효성, `receiving`은 Nginx가 보낸 최근 6분 이내 심박 신호를 뜻한다. 세 값 중 하나라도 거짓이면 실제 0건과 미관측을 구분한다. `gateway_probe`가 unknown이면 Cloudflare 터널의 전달 경로부터 확인한다.
- 보고서의 `days`는 한국 날짜별 집계다. `minutes`는 수집기가 확인한 분 수이고 `pulses`는 내부 심박 수다. 오래된 날짜의 0건을 해석할 때는 관측 공백과 자료 갱신 실패도 확인한다. `status: no observation`은 해당 날짜에 자료가 없다는 뜻이다.
- `sources.googlebot.codes`와 `groups`에서 HTTP 200·나머지 2xx·3xx·4xx·5xx 및 폰트·로고·캐릭터·기타 페이지·사이트맵과 robots·리소스별 수를 확인한다. `ms/count`는 원본 처리 시간의 평균이며 외부 네트워크 시간은 포함하지 않는다. `errors`에 최근 자료 중 최대 12개 경로와 실제 HTTP 오류 코드 분포가 있다. 경로별 전체 자료는 `run/YYYY-MM-DD.json`에 있다.
- `unique_detail_get_200`은 200으로 응답한 서로 다른 상세 주소 수이며, `first_observed_get_200`은 감시 시작 후 처음 정상 수집이 관찰된 상세 주소 수다. 과거 최초 방문 또는 색인 완료를 의미하지 않는다. `first_observed_delay_days_since_listing`은 감시 시작일 이후에 등록된 페이지의 첫 관측일까지 걸린 일수별 개수다. 시작일 이전에 이미 수록된 주소와 아직 방문이 확인되지 않은 주소는 이 분포에 포함되지 않는다. 자료가 없는 경우 평균을 0일로 계산하지 않는다.
- 집계는 `run/`의 소유자 전용 파일에 기록한다. 일자별 파일은 최근 약 100일을 보관한다. 중복 판단에 필요한 공개 상세 주소별 처음 관측일은 `seen.json`에 유지한다. 이 파일을 삭제하면 기존 주소가 처음 관측된 것으로 다시 계산될 수 있다.
- 수집기 정지가 필요하면 해당 비공개 폴더에서 `touch DISABLED`로 다음 루프 종료를 요청한다. 계속 수신이 멈췄다면 웹과 터널 재생성으로 IP가 바뀌었는지 확인한다. 원인을 해결한 후 DISABLED를 해제하고 `/bin/sh ensure.sh`를 실행한다. 컨테이너나 NAS 전체를 재시작할 필요가 없다.

## 격리 검증

`python3 -B test_meter.py`가 9개 오프라인 테스트를 수행한다. [test_nginx.py](test_nginx.py)는 환경 변수 `NGINX_BIN`으로 지정한 Nginx와 루프백 임시 포트만 사용하는 통합 시험이다. 실제 사이트에 Googlebot을 가장하는 요청은 보내지 않는다.
