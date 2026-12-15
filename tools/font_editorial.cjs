// Static, inspectable typography examples. Only measured values matching the selected
// phrase, size and source are displayed. Do not mutate global catalog/search records.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const samples = {
  note: [
    ['감사 카드', '덕분에 웃어요', '‘웃’의 받침과 다음 글자가 닿는지 살펴보세요.'],
    ['생일 카드', '태어나 줘서 고마워', '‘줘’와 ‘워’의 겹모음이 작게도 구별되는지 확인해 보세요.'],
    ['사진 뒷면', '여름밤의 바다', '‘밤’의 위아래 여백을 기준으로 줄 간격을 잡아 보세요.'],
    ['책갈피', '어제 읽은 문장', '받침이 복잡한 ‘읽’을 중심으로 크기를 정해 보세요.'],
    ['꽃다발 카드', '오늘도 꽃길', '‘꽃’과 ‘길’ 사이에 여백을 조금씩 더해 보세요.'],
    ['손편지', '보고 싶은 마음', '두 번 나오는 ㅁ이 다른 글자와 어떤 간격을 이루는지 살펴보세요.'],
    ['여행 엽서', '바람이 머문 곳', '마지막 ‘곳’이 테두리에 너무 바짝 붙지 않게 놓아 보세요.'],
    ['다이어리', '비가 그친 오후', '제목 아래에 한 줄을 더 써 보고 받침 아래 여백을 맞춰 보세요.'],
    ['메시지 카드', '늘 곁에 있어 줘', '‘곁’의 ㅌ과 ‘있’의 ㅆ이 인쇄 크기에서 뭉치지 않는지 보세요.'],
    ['일기 제목', '늦잠 잔 토요일', '‘잠’과 ‘잔’의 받침을 나란히 비교해 보세요.'],
    ['포장 메모', '작은 선물', '짧은 문구를 가로로 놓고 리본이 양 끝을 가리지 않는지 확인해 보세요.'],
    ['기록 노트', '산책의 기록', '획이 많은 ‘책’과 단순한 ‘기’의 간격부터 조절해 보세요.'],
    ['초대 카드', '우리 집에 놀러 와', '‘집에’ 뒤에서 줄을 나눴을 때 두 줄의 길이도 비교해 보세요.'],
    ['신년 엽서', '새해 첫 아침', '‘첫’과 ‘침’의 아래쪽이 답답하면 행간을 넓혀 보세요.'],
    ['기념 앨범', '한여름의 기억', '작은 사진 아래에 넣을 때는 ‘름’의 ㅁ이 또렷한지 보세요.'],
    ['약속 쪽지', '내일 세 시에 봐', '시간을 숫자로 바꿔 한글과의 높이 차이도 비교해 보세요.'],
    ['공책 표지', '천천히 걷기', '반복되는 ‘천’ 사이를 조금 벌려 글자의 리듬을 확인해 보세요.'],
    ['독서 카드', '한 줄의 위로', '한 줄로 인쇄한 뒤 하단 여백과 양옆 여백을 맞춰 보세요.'],
    ['응원 쪽지', '잘하고 있어', '‘잘’과 ‘있’에 작은 획이 모이는 부분을 살펴보세요.'],
    ['여행 일지', '기차를 타고', '‘기’와 ‘차’의 높이를 비교해 제목의 기준선을 잡아 보세요.'],
    ['마무리 인사', '다음에 또 만나요', '마지막 두 글자가 장식이나 서명과 겹치지 않도록 놓아 보세요.'],
    ['축하 카드', '첫걸음을 응원해', '‘걸’ 아래의 ㄹ이 선명한 크기부터 골라 보세요.'],
    ['간식 스티커', '달콤한 하루', '작은 원 안에 넣을 때 첫 글자와 끝 글자의 위치를 확인해 보세요.'],
    ['사진 설명', '우리가 만난 날', '‘만난’처럼 받침이 이어지는 곳의 간격을 먼저 살펴보세요.'],
    ['감사 편지', '마음을 담아', '‘음’과 ‘담’의 ㅁ이 같은 높이에서 끝나는지 비교해 보세요.'],
    ['모임 안내', '토요일에 만나요', '‘요’가 반복되는 부분을 기준으로 자간을 조정해 보세요.'],
    ['봄 엽서', '봄이 오는 소리', '‘봄’의 짧은 세로획과 ‘소’의 가로획을 나란히 살펴보세요.'],
    ['상점 쪽지', '잠시 쉬어 가요', '‘쉬’의 ㅟ가 작은 안내판에서도 읽히는지 확인해 보세요.'],
    ['축하 봉투', '새로운 시작', '문구를 가운데 놓은 뒤 ‘작’ 바깥의 여백을 확인해 보세요.'],
    ['그림일기', '눈 내리는 밤', '‘눈’과 ‘밤’의 받침이 그림과 겹치지 않도록 조절해 보세요.'],
    ['선물 태그', '너를 생각하며', '끈을 묶는 자리를 제외한 뒤 글자가 차지할 폭을 잡아 보세요.'],
    ['전시 방명록', '오래 남는 장면', '‘남는’처럼 받침이 이어진 두 글자를 붙여 읽어 보세요.'],
  ],
  title: [
    ['공연 포스터', '한밤의 축제', '‘밤’의 ㅁ 안쪽이 작게 줄여도 열려 있는지 보세요.'],
    ['전시 제목', '경계의 풍경', '첫 글자와 마지막 ‘경’을 기준으로 양옆 여백을 맞춰 보세요.'],
    ['행사 배너', '주말 책시장', '‘책’과 ‘시’ 사이를 조금 벌려 본 뒤 멀리서 읽어 보세요.'],
    ['상점 간판', '오늘의 빵', '마지막 ‘빵’의 쌍자음이 한 덩어리로 보이지 않는지 확인해 보세요.'],
    ['영상 제목', '바다로 가는 길', '모바일 크기로 줄여 ‘길’의 받침을 확인해 보세요.'],
    ['책 표지', '도시의 표정', '‘도시의’ 뒤에서 행을 바꾼 시안과 비교해 보세요.'],
    ['전단 제목', '봄맞이 장터', '‘맞’의 받침과 ‘이’의 사이를 중심으로 자간을 맞춰 보세요.'],
    ['기획전 제목', '하루 한 권', '단어 사이가 좁아지지 않게 여백을 먼저 잡아 보세요.'],
  ],
  book: [
    ['소설 첫 문장', '해가 기울었다', '여러 줄에 넣었을 때 ‘울’의 ㄹ이 아랫줄에 닿지 않는지 보세요.'],
    ['수필 본문', '먼 길을 걸었다', '‘길’과 ‘걸’의 받침이 작은 크기에서 뭉치지 않는지 확인해 보세요.'],
    ['장 제목', '숲이 들려준 이야기', '‘숲’의 아래쪽에 획이 모이는 부분을 살펴보세요.'],
    ['시집 소제목', '낮은 창 너머', '‘낮’이 다음 글자와 이어져 보이지 않는지 확인해 보세요.'],
    ['작품 설명', '종이에 남은 빛', '받침 ‘ㅊ’까지 선명하게 보이는 크기로 맞춰 보세요.'],
    ['잡지 인용문', '아침은 다시 온다', '한 줄과 두 줄을 비교해 문장의 쉼을 맞춰 보세요.'],
  ],
  body: [
    ['안내문', '오늘 운영 시간', '실제 시간과 나란히 놓고 숫자와 한글의 높이를 비교해 보세요.'],
    ['문서 소제목', '활동 보고서', '‘활’과 ‘동’의 받침 간격을 확인해 보세요.'],
    ['버튼 문구', '저장하고 닫기', '양옆 여백과 아이콘이 차지할 자리는 별도로 잡아 주세요.'],
    ['표의 열 제목', '신청 인원', '표 안에서 줄이 바뀌지 않도록 안쪽 여백까지 더해 보세요.'],
    ['일정표', '오후 세 시', '‘오후’와 시각 사이의 여백을 좁혀도 읽히는지 확인해 보세요.'],
    ['설명 자료', '이용 방법', '‘법’ 위아래의 ㅂ이 작은 크기에서도 구분되는지 확인해 보세요.'],
    ['길 안내', '도서관 가는 길', '화살표를 추가할 때 방향 표시와 문구 사이를 한 칸 비워 보세요.'],
    ['발표 자료', '다음 단계', '화면을 축소한 뒤 ‘계’의 모음이 또렷한지 확인해 보세요.'],
  ],
  code: [
    ['코드 편집기', 'if (x != 0)', '괄호와 부등호가 맞닿는지 확인해 보세요.'],
    ['터미널 출력', 'IO_01.log', '대문자 I, 소문자 l, 숫자 1이 쉽게 구분되는지 보세요.'],
    ['파일 목록', 'file_001.txt', '파일명 끝의 숫자와 확장자 사이에 점이 또렷한지 확인해 보세요.'],
    ['코드 예시', 'list[0] = 1', '대괄호 안의 0과 등호 옆의 1을 비교해 보세요.'],
  ],
  script: [
    ['청첩장', 'Save the Date', 'S와 D의 시작 획이 위쪽 장식에 닿지 않도록 여백을 잡아 보세요.'],
    ['엽서 인사', 'Dear June', 'J 아래의 획이 다음 줄에 닿는지 확인해 보세요.'],
    ['감사 카드', 'Thank You', 'T와 Y의 윗부분을 기준으로 장식과의 거리를 조절해 보세요.'],
    ['초대 문구', 'Be Our Guest', '각 단어의 첫 대문자가 서로 붙어 보이지 않게 배치해 보세요.'],
    ['사진 서명', 'Emily Rose', 'y 아래의 여백과 R 앞의 간격을 확인해 보세요.'],
    ['편지 끝인사', 'With Love', 'W의 첫 획과 L의 시작 부분에 여유를 두세요.'],
    ['꽃다발 리본', 'For You', 'Y의 양옆이 리본의 접힌 부분에 가리지 않게 해 보세요.'],
    ['앨범 제목', 'Sunny Days', '반복되는 n과 끝이 내려오는 y의 간격을 살펴보세요.'],
    ['결혼식 안내', 'Our Wedding', 'W와 끝의 g가 위아래 장식에 닿지 않는지 확인해 보세요.'],
    ['간식 라벨', 'Sweet Pea', '두 e가 뭉쳐 보이지 않는 크기로 맞춰 보세요.'],
    ['브랜드 서명 시안', 'Olive Lane', 'O와 L의 시작 위치를 기준으로 글자 사이 간격을 확인해 보세요.'],
    ['선물 카드', 'Happy Day', 'pp와 y가 이어지는 아래쪽에 여백을 두세요.'],
    ['여행 엽서', 'Wish You Were Here', '두 W가 만드는 간격과 줄바꿈 위치를 비교해 보세요.'],
    ['커피 메뉴', 'Cafe Latte', '반복되는 t의 가로획이 서로 겹치는지 살펴보세요.'],
    ['가게 창문 안내', 'We Are Open', 'O와 p의 안쪽 공간이 줄여도 열려 보이는지 확인해 보세요.'],
    ['결혼 선물', 'Just Married', 'J 왼쪽 여백과 마지막 d 오른쪽의 공간을 비교해 보세요.'],
    ['초대장 서명', 'Grace Kelly', 'y 아래의 여백을 보고 날짜를 적을 위치를 정해 보세요.'],
    ['가게 유리문', 'Good Morning', '처음의 G와 끝의 g가 어디까지 뻗는지 살펴보세요.'],
    ['기념일 편지', 'Always Yours', 'A와 Y의 첫 획이 앞뒤 장식에 닿지 않게 해 보세요.'],
    ['디저트 카드', 'Honey Cake', 'y와 C 사이의 단어 간격을 조절해 보세요.'],
    ['연말 카드', 'Happy Holidays', '두 H가 같은 위치에 오도록 두 줄로 나눠 보세요.'],
    ['공연 프로그램', 'Opening Night', 'g가 들어간 두 단어 아래에 시간을 적을 공간을 남겨 보세요.'],
    ['신혼여행 앨범', 'First Summer', '반복되는 m 사이가 좁아 보이면 표지 너비를 더 써 보세요.'],
    ['상점 입간판', 'Fresh Flowers', '두 번 쓰인 F의 오른쪽에 남는 공간을 비교해 보세요.'],
    ['메모 첫 줄', 'Hello Again', '연달아 놓인 l이 하나로 읽히지 않는지 확인해 보세요.'],
    ['티켓 뒷면', 'See You Soon', '두 S를 한 줄에 나란히 놓은 뒤 여백을 맞춰 보세요.'],
    ['수첩 표지', 'My Diary', '두 단어의 마지막 y가 장식과 겹치지 않는 위치를 찾으세요.'],
  ],
  display: [
    ['공연 제목', 'LIVE SHOW', 'W가 끝에서 잘리지 않도록 오른쪽 여백을 확인해 보세요.'],
    ['영화 포스터', 'NIGHT TRAIN', 'T와 R 사이의 간격을 기준으로 자간을 조절해 보세요.'],
    ['음반 표지', 'Blue Moon', 'oo의 둥근 내부가 작은 이미지에서도 구별되는지 보세요.'],
    ['시장 현수막', 'FRESH FRUIT', 'F와 R이 반복되는 두 단어의 시작선을 비교해 보세요.'],
    ['전시 제목', 'OPEN STUDIO', '첫 O와 마지막 O 양쪽에 같은 여백을 두고 비교해 보세요.'],
    ['경기 안내', 'GAME DAY', 'A와 Y가 만나는 곳을 가볍게 조여 본 뒤 비교해 보세요.'],
    ['표지 문구', 'New Voices', 'N과 V가 만드는 대각선 사이의 빈 공간을 살펴보세요.'],
    ['입간판', 'DAILY MENU', '두 단어를 위아래로 배치했을 때도 폭을 비교해 보세요.'],
    ['전시 배너', 'ART WEEK', 'EE가 나란히 놓인 부분이 뭉치지 않는지 확인해 보세요.'],
    ['영상 표지', 'ROAD TRIP', 'O와 A가 만드는 안쪽 공간을 축소해서 확인해 보세요.'],
  ],
  print: [
    ['소설 첫 줄', 'It was midnight', 'g와 h가 있는 줄의 위아래가 답답하면 행간을 넓혀 보세요.'],
    ['잡지 제목', 'Sunday Review', 'y와 R이 있는 단어 사이의 간격을 살펴보세요.'],
    ['책 표지', 'The Last Leaf', '두 L을 기준으로 둘째 줄의 시작을 맞춰 보세요.'],
    ['책 소제목', 'Chapter One', 'p가 내려오는 부분과 O의 높이를 확인해 보세요.'],
    ['전시 도록', 'Ink on Paper', 'P와 p를 나란히 보고 소문자의 크기를 가늠해 보세요.'],
    ['쪽 머리말', 'Field Notes', '작게 인쇄해 i의 점과 l이 구별되는지 확인해 보세요.'],
    ['본문 견본', 'A quiet morning', 'q와 g가 아래 줄의 글자에 가까워지지 않는지 살펴보세요.'],
    ['기사 제목', 'City Lights', 'y와 g가 놓인 곳에서 아랫줄과의 거리를 확인해 보세요.'],
  ],
  ui: [
    ['메뉴 항목', 'My Account', 'y 아래에 남는 공간까지 보며 버튼의 높이를 잡아 보세요.'],
    ['앱 버튼', 'Sign in', 'i의 점과 g의 아래쪽을 보고 세로 중앙에 맞춰 보세요.'],
    ['목록 제목', 'All Files', 'll이 붙어 한 글자로 보이지 않는지 확인해 보세요.'],
    ['주소 입력란', 'Email address', '작게 줄였을 때 a와 e의 안쪽이 구분되는지 확인해 보세요.'],
    ['결제 버튼', 'Add to Cart', '대문자 A와 C의 높이를 기준으로 아이콘을 정렬해 보세요.'],
    ['탐색 메뉴', 'Travel Guide', 'T 옆의 빈 공간과 G 앞의 단어 간격을 비교해 보세요.'],
    ['설정 항목', 'Notifications', '반복되는 i의 점이 작은 크기에서 또렷한지 보세요.'],
    ['검색 버튼', 'Find a Store', 'F와 S 사이의 소문자가 작아 보이지 않는지 살펴보세요.'],
  ]
};


const custom = {
  'k-intendard': ['코드 리뷰', 'if (값 == 10)', '같은 줄의 ‘값’을 영문 두 글자로 바꿔서 등호가 같은 열에 남는지 확인해 보세요.'],
  'k-caskoding': ['터미널 로그', 'IO_01.log', '일반과 굵은 글씨를 번갈아 적용해 대문자 I, 숫자 1, 소문자 l을 구별해 보세요.'],
  'k-songsan-eungbong': ['독서 모임 책갈피', '책을 펼치는 밤', '‘펼’의 가로획과 받침이 겹쳐 보이면 글자 크기를 키우고 ‘밤’을 다음 줄에 놓아 보세요.'],
  'k-uhbee-kairumischief': ['그림일기 제목', '신나는 물장난', '‘물’과 ‘장’에 들어가는 받침을 보면서 400과 700 중 어느 굵기가 그림과 잘 어울리는지 비교해 보세요.'],
  'k-uhbee-namjieun': ['손편지 첫 줄', '잘 지내고 있지', '두 번 나오는 ‘지’의 높이를 기준 삼아 손편지의 줄 간격을 맞춰 보세요.'],
  'k-ownglyph-03374109-178f-4beb-a5b7-92420385ac66': ['정원 일지', '새싹이 돋았다', '‘싹’의 쌍시옷과 ‘돋’의 받침이 작은 꼬리표에서도 읽히는지 확인해 보세요.'],
  'k-ownglyph-463398d0-55b4-44d6-8df4-0040d5ea6ae1': ['여행 엽서', '기차를 기다리며', '두 번 나오는 ‘기’를 두 줄의 첫 글자로 맞춰 보면 행간을 정하기 쉽습니다.'],
  'k-ownglyph-def11693-eba3-479c-853c-aca389fd9037': ['사진 앨범', '오늘의 옷차림', '‘옷’과 ‘차’가 한 덩어리로 보이면 자간을 조금 늘려 보세요.'],
  'single-day': ['다이어리 한 줄', '오늘도 한 걸음', '모눈 안에 넣어 ‘한’과 ‘걸’의 받침이 가로줄과 겹치는지 확인해 보세요.'],
  'nanum-gothic': ['생활 안내문', '접수 기간 안내', '본문에는 400, 제목에는 700과 800을 적용해 ‘접’의 ㅂ 안쪽을 비교해 보세요.'],
  'bagel-fat-one': ['간식 메뉴판', '몽글몽글 도넛', '‘몽’의 ㅇ 안쪽이 보이는 크기까지 줄여 본 뒤 두 단어의 간격을 잡아 보세요.'],
  'hi-melody': ['냉장고 메모', '우유 한 잔', '‘우’와 ‘유’ 아래 짧은 세로획의 수가 멀리서도 구별되는지 보세요.'],
  'k-hakgyoansim-poster-b': ['동아리 모집 포스터', '함께할 친구 모집', '‘함께할’과 ‘친구 모집’을 두 줄로 나누고 ‘할’과 ‘집’의 받침이 선명하게 보이는지 점검해 보세요.'],
  'k-busan-dandi-gothic': ['정류장 안내판', '부산역 2번 출구', '출구 번호에 700을, 지명에 300과 500을 적용해 숫자와 한글의 무게를 맞춰 보세요.'],
  'k-pretendard': ['결제 화면', '총 12,500원', '금액에 600, 단위에 400을 적용해 쉼표가 보이는지, 숫자와 ‘원’이 줄을 잘 맞추는지 확인해 보세요.'],
  'k-clova-oensonjabidoyebbeo': ['선물 포장 띠지', '너에게 건네는 봄', '띠지를 감았을 때 첫 글자 ‘너’와 끝 글자 ‘봄’이 접히는 부분에 걸리지 않게 폭을 잡아 보세요.'],
  'k-paperlogy': ['발표 자료', '분기별 실적 비교', '표 제목을 700, 항목을 400으로 놓고 슬라이드를 축소했을 때 ‘별’의 받침을 읽을 수 있는지 확인해 보세요.'],
  'k-ygot-jalnan2': ['여행 썸네일', '주말엔 바다로', '단어 사이에서 줄을 바꿔 ‘엔’과 ‘로’가 사진의 어느 부분에 놓이는지 비교해 보세요.'],
  'e-great-vibes': ['청첩장 이름', 'Grace and George', '대문자 G가 두 번 나오므로 같은 글자를 왼쪽에 맞춰 두 줄의 균형을 확인할 수 있습니다.'],
  'e-cormorant': ['시집 표지', 'A Quiet Garden', 'Q 아래 꼬리를 기준으로 부제와의 간격을 정하고 300과 600에서 가는 획을 비교해 보세요.'],
  'e-literata': ['소설 본문', 'Beyond the river', 'y가 있는 줄 아래에 대문자로 시작하는 줄을 붙여 보고, 작은 화면에서 줄 간격을 정해 보세요.'],
  'e-italianno': ['초대장 첫 줄', 'You are invited', '첫 Y의 위쪽과 끝 d의 오른쪽에 남는 여백을 보고 문장을 가운데로 맞춰 보세요.'],
  'e-mr-dafoe': ['레코드 표지', 'Friday Nights', 'F의 첫 획과 아래로 뻗는 y, g가 표지 가장자리에 잘리지 않는지 확인해 보세요.'],
  'e-cantata-one': ['문화면 소제목', 'Arts and Music', 'A와 M 사이 소문자 높이를 기준으로 두 단어의 간격을 조절해 보세요.'],
  'e-sigmar-one': ['축제 현수막', 'BLOCK PARTY', 'B와 R의 속공간이 축소한 시안에서도 구별되는지 살펴보세요.'],
  'e-asul': ['전시 도록', 'Art and Form', '작품명은 700, 설명은 400으로 놓고 대문자 A와 F의 획이 어떻게 달라지는지 확인해 보세요.'],
  'e-red-rose': ['꽃집 간판', 'ROSE ROOM', '두 단어의 RO를 위아래로 맞춘 뒤 400과 700에서 O의 안쪽 여백을 비교해 보세요.'],
  'e-clicker-script': ['감사 카드 서명', 'With love, Lucy', '쉼표 뒤 L의 첫 획이 앞 단어와 붙는지, 끝의 y 아래에 여백이 충분한지 살펴보세요.'],
  'e-slabo-13px': ['사진 설명', 'Field notes 01', '13px에서 i의 점과 숫자 1을 살펴본 뒤 같은 문구를 16px로 키워 비교해 보세요.', 13],
  'e-joan': ['책의 장 제목', 'Chapter Eight', 'p와 g가 아래로 뻗는 만큼 본문 첫 줄과 떨어뜨려 보세요.'],
  'e-alumni-sans-pinstripe': ['시간표 열 제목', 'ARRIVAL 11 AM', '축소한 화면에서도 숫자 1 두 개와 대문자 I가 따로 보이는지 살펴보세요.'],
  'e-protestrevolution': ['공연 전단', 'Make Some Noise', 'M, S, N이 각 줄의 시작에 오도록 나눈 뒤 세 대문자의 좌우 여백을 맞춰 보세요.'],
  'e-redaction35': ['잡지 표제', 'Edition No. 35', '400과 700을 번갈아 적용하며 마침표와 숫자 3, 5의 모서리를 비교해 보세요.'],
};

function profile(f) {
  if (f.tags?.some(t => t === '고정폭' || t === '코딩')) return 'code';
  const en = f.id.startsWith('e-');
  if (f.category === '고딕') return en ? 'ui' : 'body';
  if (f.category === '손글씨') return en ? 'script' : 'note';
  if (f.category === '명조') return en ? 'print' : 'book';
  return en ? 'display' : 'title';
}
function hash(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
function plan(f, used = new Set()) {
  if (f.id.startsWith('d-') || f.id.startsWith('e-flow-')) return null;
  const group = profile(f);
  const pool = samples[group];
  const seed = parseInt(hash(f.id).slice(0, 8), 16);
  let choice = custom[f.id] || pool[seed % pool.length];
  for (let i = 1; !custom[f.id] && used.has(choice[1]) && i < pool.length; i++) {
    choice = pool[(seed + i) % pool.length];
  }
  const [context, phrase, hint, px] = choice;
  used.add(phrase);
  const size = px || ({ui: 16, body: 18, code: 16, book: 18, print: 18, script: 32, note: 28, title: 40, display: 40})[group];
  const weights = (f.weightsUnknown ? [] : [...f.weights]).sort((a,b)=>Math.abs(a-400)-Math.abs(b-400));
  return {id:f.id, context, phrase, hint, size, weights:weights.map(w=>[w, hash([f.id, f.name, w, f.webfont?.[w], phrase, size]).slice(0,16)])};
}
// Keep choices stable across sorting and avoid repeating examples on entries
// whose existing introductions are identical, even when their metrics differ.
function plans(fonts) {
  const seen = new Map(), result = new Map();
  const key = f => (f.added || '') + ' ' + f.id;
  for (const f of [...fonts].sort((a,b)=>key(a) < key(b) ? -1 : 1)) {
    if (!seen.has(f.desc)) seen.set(f.desc, new Set());
    const job = plan(f, seen.get(f.desc));
    if (job) result.set(f.id, job);
  }
  return result;
}
function readCatalog(root) {
  const vm = require('node:vm');
  const context = vm.createContext({});
  vm.runInContext(['data','data_en','data_db'].map(n=>fs.readFileSync(path.join(root,'html/js/'+n+'.js'),'utf8')).join('\n')+';this.d=[...FONTS,...FONTS_EN,...FONTS_DB];', context);
  return context.d;
}
if (require.main===module) {
  process.stdout.write(JSON.stringify([...plans(readCatalog(process.argv[2] || process.cwd())).values()]));
}


function special(f) {
  if (f.id.startsWith('e-flow-')) {
    const shape = f.id === 'e-flow-block' ? '블록' : '양끝이 둥근 막대';
    return 'Dan Ross의 화면 시안용 서체입니다. 로딩 화면에서 ‘Latest stories’를 넣으면 단어 자리가 ' + shape + ' 모양으로 표시됩니다. 실제 제목으로 바꿨을 때 줄 수와 카드 높이가 유지되는지 확인해 보세요.';
  }
  if (!f.icons?.length) return f.desc;
  const [example, name, alias] = f.icons[0];
  let tip;
  if (f.id.startsWith('d-libre-barcode')) {
    tip = '라벨 시안에 ‘' + example + '’ 같은 값을 넣어 양쪽 여백을 잡고, 실제 출력물은 인코딩 후 스캐너로 판독해 원래 값과 대조하세요.';
  } else if (f.id.startsWith('d-flow-') || f.id.startsWith('d-redacted')) {
    tip = '목록 화면에서 예시 ‘' + example + '’ 및 길이가 다른 문장을 번갈아 넣고 줄바꿈을 비교해 보세요. 원문은 복사할 수 있으니 시안에는 가상 문구를 쓰세요.';
  } else if (f.id === 'd-linefont' || f.id === 'd-wavefont') {
    tip = '‘' + example + '’ 순서로 입력해 선의 연결을 확인한 뒤 글자 간격을 바꿔 빈틈이 생기는지 살펴보세요.';
  } else if (f.id.startsWith('d-material-')) {
    const [pair, label] = f.icons[1];
    tip = '탐색 막대의 집과 ' + label + ' 아이콘에는 각각 ‘' + example + '’과 ‘' + pair + '’를 입력합니다. 영문이 그대로 보이면 글꼴 적용과 합자 설정을 확인하세요.';
  } else if (f.id === 'd-choso' || f.id === 'd-teranoptia') {
    const seq = f.icons.slice(0, 3).map(i=>i[0]).join('');
    tip = '‘' + seq + '’ 순서로 입력한 문양을 반복해 책갈피 가장자리에 놓고, 이어지는 부분의 간격을 맞춰 보세요.';
  } else if ([...example].length === 1) {
    const code = 'U+' + example.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
    tip = alias ? '목록의 ‘' + name + '’ 아이콘(' + alias + ')은 이 글꼴의 ' + code + ' 위치에 있습니다. 메뉴에 넣을 때는 글꼴을 바꾸면 같은 코드가 다른 모양으로 보일 수 있으니 주의하세요.'
      : '견본의 ' + name + ' 기호는 ' + code + '입니다. 문장에 넣은 뒤 옆 글자와 높이를 비교해 기준선을 맞춰 보세요.';
  }
  return tip ? f.desc + ' ' + tip : f.desc;
}

// Metrics are [sample signature, weight, horizontal advance, ink height] in CSS px.
// Do not estimate a missing glyph or substitute a different family for measurement.
function build(fonts) {
  const file = path.join(__dirname, 'state', 'font_measures.json');
  const measures = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : {};
  const entries = Object.create(null);
  const jobs = plans(fonts);
  for (const f of fonts) {
    const item = jobs.get(f.id);
    if (!item) {
      entries[f.id] = special(f);
      continue;
    }
    const {context, phrase, hint, size, weights} = item;
    const [signature, weight, width, height] = measures[f.id] || [];
    const measured = weights.some(([w, d])=>w === weight && d === signature)
      && Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0;
    const caption = measured
      ? context + ' 예시 ‘' + phrase + '’의 한 줄 폭은 약 ' + width + 'px, 획의 맨 위부터 아래까지 높이는 약 ' + height + 'px입니다(글자 크기 ' + size + 'px, 굵기 ' + weight + ').'
      : context + ' 예시로 ‘' + phrase + '’ 같은 문구를 써 보세요.';
    entries[f.id] = [f.desc, caption, hint].filter(Boolean).join(' ');
  }
  return entries;
}

module.exports = Object.assign(build, {readCatalog, plans});

