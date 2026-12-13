import { shuffle, type QuizQuestion } from '../lib/quiz';

export interface BasicItem {
  id: string;
  jp: string;
  reading: string;
  ko: string;
  note?: string;
  irregular?: boolean;
}

export interface BasicGroup {
  id: string;
  label: string;
  guide: string;
  items: BasicItem[];
}

export const basicGroups: BasicGroup[] = [
  {
    id: 'numbers',
    label: '숫자',
    guide: '300·600·800(ひゃく 변화)과 3,000·8,000(せん 변화)의 탁음·촉음 예외만 확실히 익혀 두세요.',
    items: [
      { id: 'num-0', jp: '0 / 零', reading: 'ゼロ / れい', ko: '0 (영)' },
      { id: 'num-1', jp: '1 / 一', reading: 'いち', ko: '1' },
      { id: 'num-2', jp: '2 / 二', reading: 'に', ko: '2' },
      { id: 'num-3', jp: '3 / 三', reading: 'さん', ko: '3' },
      { id: 'num-4', jp: '4 / 四', reading: 'よん / し', ko: '4', note: '일상에서는 よん을 더 많이 씀', irregular: true },
      { id: 'num-5', jp: '5 / 五', reading: 'ご', ko: '5' },
      { id: 'num-6', jp: '6 / 六', reading: 'ろく', ko: '6' },
      { id: 'num-7', jp: '7 / 七', reading: 'なな / しち', ko: '7', note: '일상에서는 なな를 더 많이 씀', irregular: true },
      { id: 'num-8', jp: '8 / 八', reading: 'はち', ko: '8' },
      { id: 'num-9', jp: '9 / 九', reading: 'きゅう / く', ko: '9', irregular: true },
      { id: 'num-10', jp: '10 / 十', reading: 'じゅう', ko: '10' },
      { id: 'num-100', jp: '100 / 百', reading: 'ひゃく', ko: '백' },
      { id: 'num-300', jp: '300 / 三百', reading: 'さんびゃく', ko: '300', note: 'ひゃく → びゃく', irregular: true },
      { id: 'num-600', jp: '600 / 六百', reading: 'ろっぴゃく', ko: '600', note: '촉음 + ぴゃく', irregular: true },
      { id: 'num-800', jp: '800 / 八百', reading: 'はっぴゃく', ko: '800', note: '촉음 + ぴゃく', irregular: true },
      { id: 'num-1000', jp: '1,000 / 千', reading: 'せん', ko: '천' },
      { id: 'num-3000', jp: '3,000 / 三千', reading: 'さんぜん', ko: '3,000', note: 'せん → ぜん', irregular: true },
      { id: 'num-8000', jp: '8,000 / 八千', reading: 'はっせん', ko: '8,000', note: '촉음 변화', irregular: true },
      { id: 'num-10000', jp: '10,000 / 一万', reading: 'いちまん', ko: '1만', note: '千과 달리 一(いち)을 붙임' },
      { id: 'num-100m', jp: '1億', reading: 'いちおく', ko: '1억' },
    ],
  },
  {
    id: 'native',
    label: '개수 (하나~열)',
    guide: '물건 개수를 셀 때 가장 무난하게 쓰는 고유어 숫자입니다. 10개까지만 쓰며 11개부터는 일반 숫자를 씁니다.',
    items: [
      { id: 'nat-1', jp: '一つ', reading: 'ひとつ', ko: '1개 (하나)', irregular: true },
      { id: 'nat-2', jp: '二つ', reading: 'ふたつ', ko: '2개 (둘)', irregular: true },
      { id: 'nat-3', jp: '三つ', reading: 'みっつ', ko: '3개 (셋)', irregular: true },
      { id: 'nat-4', jp: '四つ', reading: 'よっつ', ko: '4개 (넷)', irregular: true },
      { id: 'nat-5', jp: '五つ', reading: 'いつつ', ko: '5개 (다섯)', irregular: true },
      { id: 'nat-6', jp: '六つ', reading: 'むっつ', ko: '6개 (여섯)', irregular: true },
      { id: 'nat-7', jp: '七つ', reading: 'ななつ', ko: '7개 (일곱)', irregular: true },
      { id: 'nat-8', jp: '八つ', reading: 'やっつ', ko: '8개 (여덟)', irregular: true },
      { id: 'nat-9', jp: '九つ', reading: 'ここのつ', ko: '9개 (아홉)', irregular: true },
      { id: 'nat-10', jp: '十', reading: 'とお', ko: '10개 (열)', note: 'つ가 붙지 않음', irregular: true },
      { id: 'nat-q', jp: 'いくつ', reading: 'いくつ', ko: '몇 개 / 몇 살(높임)' },
    ],
  },
  {
    id: 'days',
    label: '요일 · 시점',
    guide: '요일과 어제·오늘·내일·지난주·다음 달 같은 기본 시간 표현입니다.',
    items: [
      { id: 'day-mon', jp: '月曜日', reading: 'げつようび', ko: '월요일' },
      { id: 'day-tue', jp: '火曜日', reading: 'かようび', ko: '화요일' },
      { id: 'day-wed', jp: '水曜日', reading: 'すいようび', ko: '수요일' },
      { id: 'day-thu', jp: '木曜日', reading: 'もくようび', ko: '목요일' },
      { id: 'day-fri', jp: '金曜日', reading: 'きんようび', ko: '금요일' },
      { id: 'day-sat', jp: '土曜日', reading: 'どようび', ko: '토요일' },
      { id: 'day-sun', jp: '日曜日', reading: 'にちようび', ko: '일요일' },
      { id: 'day-q', jp: '何曜日', reading: 'なんようび', ko: '무슨 요일' },
      { id: 'day-d-2', jp: '一昨日', reading: 'おととい', ko: '그저께', irregular: true },
      { id: 'day-d-1', jp: '昨日', reading: 'きのう', ko: '어제', irregular: true },
      { id: 'day-d0', jp: '今日', reading: 'きょう', ko: '오늘', irregular: true },
      { id: 'day-d1', jp: '明日', reading: 'あした', ko: '내일', irregular: true },
      { id: 'day-d2', jp: '明後日', reading: 'あさって', ko: '모레', irregular: true },
      { id: 'day-wkd', jp: '平日 / 週末', reading: 'へいじつ / しゅうまつ', ko: '평일 / 주말' },
      { id: 'day-wk', jp: '先週 / 今週 / 来週', reading: 'せんしゅう / こんしゅう / らいしゅう', ko: '지난주 / 이번 주 / 다음 주' },
      { id: 'day-mo', jp: '先月 / 今月 / 来月', reading: 'せんげつ / こんげつ / らいげつ', ko: '지난달 / 이번 달 / 다음 달' },
      { id: 'day-yr', jp: '去年 / 今年 / 来年', reading: 'きょねん / ことし / らいねん', ko: '작년 / 올해 / 내년', note: '今年(ことし) 특수 읽기', irregular: true },
    ],
  },
  {
    id: 'calendar',
    label: '월 · 날짜',
    guide: '4·7·9월과 1~10일, 14일, 20일(はつか), 24일이 가장 자주 틀리는 핵심 구간입니다.',
    items: [
      { id: 'mo-1', jp: '1月', reading: 'いちがつ', ko: '1월' },
      { id: 'mo-2', jp: '2月', reading: 'にがつ', ko: '2월' },
      { id: 'mo-3', jp: '3月', reading: 'さんがつ', ko: '3월' },
      { id: 'mo-4', jp: '4月', reading: 'しがつ', ko: '4월', note: 'よんがつ 아님', irregular: true },
      { id: 'mo-5', jp: '5月', reading: 'ごがつ', ko: '5월' },
      { id: 'mo-6', jp: '6月', reading: 'ろくがつ', ko: '6월' },
      { id: 'mo-7', jp: '7月', reading: 'しちがつ', ko: '7월', note: 'なながつ보다 しちがつ가 표준', irregular: true },
      { id: 'mo-8', jp: '8月', reading: 'はちがつ', ko: '8월' },
      { id: 'mo-9', jp: '9月', reading: 'くがつ', ko: '9월', note: 'きゅうがつ 아님', irregular: true },
      { id: 'mo-10', jp: '10月', reading: 'じゅうがつ', ko: '10월' },
      { id: 'mo-11', jp: '11月', reading: 'じゅういちがつ', ko: '11월' },
      { id: 'mo-12', jp: '12月', reading: 'じゅうにがつ', ko: '12월' },
      { id: 'dt-1', jp: '1日', reading: 'ついたち', ko: '1일 (초하루)', irregular: true },
      { id: 'dt-2', jp: '2日', reading: 'ふつか', ko: '2일 / 이틀', irregular: true },
      { id: 'dt-3', jp: '3日', reading: 'みっか', ko: '3일 / 사흘', irregular: true },
      { id: 'dt-4', jp: '4日', reading: 'よっか', ko: '4일 / 나흘', irregular: true },
      { id: 'dt-5', jp: '5日', reading: 'いつか', ko: '5일 / 닷새', irregular: true },
      { id: 'dt-6', jp: '6日', reading: 'むいか', ko: '6일 / 엿새', irregular: true },
      { id: 'dt-7', jp: '7日', reading: 'なのか', ko: '7일 / 이레', irregular: true },
      { id: 'dt-8', jp: '8日', reading: 'ようか', ko: '8일 / 여드레', irregular: true },
      { id: 'dt-9', jp: '9日', reading: 'ここのか', ko: '9일 / 아흐레', irregular: true },
      { id: 'dt-10', jp: '10日', reading: 'とおか', ko: '10일 / 열흘', irregular: true },
      { id: 'dt-14', jp: '14日', reading: 'じゅうよっか', ko: '14일', irregular: true },
      { id: 'dt-20', jp: '20日', reading: 'はつか', ko: '20일 / 스무날', irregular: true },
      { id: 'dt-24', jp: '24日', reading: 'にじゅうよっか', ko: '24일', irregular: true },
      { id: 'dt-q', jp: '何日', reading: 'なんにち', ko: '며칠 / 몇 일' },
    ],
  },
  {
    id: 'time',
    label: '시간 · 분',
    guide: '4시(よじ)·7시(しちじ)·9시(くじ)와, 분(ふん/ぷん)이 1·3·4·6·8·10에서 ぷん으로 바뀌는 규칙을 익히세요.',
    items: [
      { id: 'tm-1h', jp: '1時', reading: 'いちじ', ko: '1시' },
      { id: 'tm-4h', jp: '4時', reading: 'よじ', ko: '4시', note: 'よんじ 아님', irregular: true },
      { id: 'tm-7h', jp: '7時', reading: 'しちじ', ko: '7시', irregular: true },
      { id: 'tm-9h', jp: '9時', reading: 'くじ', ko: '9시', note: 'きゅうじ 아님', irregular: true },
      { id: 'tm-qh', jp: '何時', reading: 'なんじ', ko: '몇 시' },
      { id: 'tm-1m', jp: '1分', reading: 'いっぷん', ko: '1분', irregular: true },
      { id: 'tm-2m', jp: '2分', reading: 'にふん', ko: '2분' },
      { id: 'tm-3m', jp: '3分', reading: 'さんぷん', ko: '3분', irregular: true },
      { id: 'tm-4m', jp: '4分', reading: 'よんぷん', ko: '4분', irregular: true },
      { id: 'tm-5m', jp: '5分', reading: 'ごふん', ko: '5분' },
      { id: 'tm-6m', jp: '6分', reading: 'ろっぷん', ko: '6분', irregular: true },
      { id: 'tm-7m', jp: '7分', reading: 'ななふん', ko: '7분' },
      { id: 'tm-8m', jp: '8分', reading: 'はっぷん', ko: '8분', irregular: true },
      { id: 'tm-9m', jp: '9分', reading: 'きゅうふん', ko: '9분' },
      { id: 'tm-10m', jp: '10分', reading: 'じゅっぷん', ko: '10분', irregular: true },
      { id: 'tm-30m', jp: '30分 / 半', reading: 'さんじゅっぷん / はん', ko: '30분 / 반' },
      { id: 'tm-qm', jp: '何分', reading: 'なんぷん', ko: '몇 분', irregular: true },
      { id: 'tm-ampm', jp: '午前 / 午後', reading: 'ごぜん / ごご', ko: '오전 / 오후' },
    ],
  },
  {
    id: 'age',
    label: '나이',
    guide: '1·8·10세의 촉음 변화(っさい)와 20세(はたち) 특수 읽기가 핵심입니다.',
    items: [
      { id: 'age-1', jp: '1歳', reading: 'いっさい', ko: '1살', irregular: true },
      { id: 'age-2', jp: '2歳', reading: 'にさい', ko: '2살' },
      { id: 'age-3', jp: '3歳', reading: 'さんさい', ko: '3살' },
      { id: 'age-4', jp: '4歳', reading: 'よんさい', ko: '4살' },
      { id: 'age-5', jp: '5歳', reading: 'ごさい', ko: '5살' },
      { id: 'age-6', jp: '6歳', reading: 'ろくさい', ko: '6살' },
      { id: 'age-7', jp: '7歳', reading: 'ななさい', ko: '7살' },
      { id: 'age-8', jp: '8歳', reading: 'はっさい', ko: '8살', irregular: true },
      { id: 'age-9', jp: '9歳', reading: 'きゅうさい', ko: '9살' },
      { id: 'age-10', jp: '10歳', reading: 'じゅっさい', ko: '10살', irregular: true },
      { id: 'age-18', jp: '18歳', reading: 'じゅうはっさい', ko: '18살', irregular: true },
      { id: 'age-20', jp: '20歳', reading: 'はたち', ko: '20살 (스무 살)', note: 'にじゅっさい도 쓰지만 はたち가 대표', irregular: true },
      { id: 'age-30', jp: '30歳', reading: 'さんじゅっさい', ko: '30살', irregular: true },
      { id: 'age-q1', jp: '何歳', reading: 'なんさい', ko: '몇 살 (일반)' },
      { id: 'age-q2', jp: 'おいくつ', reading: 'おいくつ', ko: '연세가 어떻게 되세요 (정중)' },
    ],
  },
  {
    id: 'ordinal',
    label: '서수 · 횟수',
    guide: '순서(〜番目, 〜つ目)와 횟수(〜回: 1·6·8·10회 촉음 변화) 표현입니다.',
    items: [
      { id: 'ord-1', jp: '一番目', reading: 'いちばんめ', ko: '첫 번째' },
      { id: 'ord-2', jp: '二番目', reading: 'にばんめ', ko: '두 번째' },
      { id: 'ord-3', jp: '三番目', reading: 'さんばんめ', ko: '세 번째' },
      { id: 'ord-a1', jp: '一つ目', reading: 'ひとつめ', ko: '첫 번째 (사물·항목)' },
      { id: 'ord-a2', jp: '二つ目', reading: 'ふたつめ', ko: '두 번째 (사물·항목)' },
      { id: 'ord-a3', jp: '三つ目', reading: 'みっつめ', ko: '세 번째 (사물·항목)' },
      { id: 'ord-first', jp: '最初 / 次 / 最後', reading: 'さいしょ / つぎ / さいご', ko: '맨 처음 / 다음 / 마지막' },
      { id: 'cnt-1', jp: '1回', reading: 'いっかい', ko: '1회 (한 번)', irregular: true },
      { id: 'cnt-2', jp: '2回', reading: 'にかい', ko: '2회 (두 번)' },
      { id: 'cnt-3', jp: '3回', reading: 'さんかい', ko: '3회 (세 번)' },
      { id: 'cnt-6', jp: '6回', reading: 'ろっかい', ko: '6회', irregular: true },
      { id: 'cnt-8', jp: '8回', reading: 'はっかい', ko: '8회', irregular: true },
      { id: 'cnt-10', jp: '10回', reading: 'じゅっかい', ko: '10회', irregular: true },
      { id: 'cnt-q', jp: '何回', reading: 'なんかい', ko: '몇 번 / 몇 회' },
    ],
  },
  {
    id: 'counters',
    label: '단위 (조수사)',
    guide: '식당·쇼핑·호텔에서 바로 쓰는 필수 단위들입니다. 1·3·6·8에서 소리가 바뀌는 것만 따로 체크해 두세요.',
    items: [
      { id: 'ctr-p1', jp: '一人', reading: 'ひとり', ko: '1명 (혼자)', irregular: true },
      { id: 'ctr-p2', jp: '二人', reading: 'ふたり', ko: '2명 (둘)', irregular: true },
      { id: 'ctr-p3', jp: '三人', reading: 'さんにん', ko: '3명' },
      { id: 'ctr-p4', jp: '四人', reading: 'よにん', ko: '4명', note: 'よんにん 아님', irregular: true },
      { id: 'ctr-pq', jp: '何人', reading: 'なんにん', ko: '몇 명' },
      { id: 'ctr-f1', jp: '1階', reading: 'いっかい', ko: '1층', irregular: true },
      { id: 'ctr-f3', jp: '3階', reading: 'さんがい', ko: '3층', note: 'かい → がい', irregular: true },
      { id: 'ctr-fq', jp: '何階', reading: 'なんがい', ko: '몇 층', irregular: true },
      { id: 'ctr-c1', jp: '1杯', reading: 'いっぱい', ko: '1잔 / 1그릇', irregular: true },
      { id: 'ctr-c3', jp: '3杯', reading: 'さんばい', ko: '3잔 / 3그릇', irregular: true },
      { id: 'ctr-l1', jp: '1本', reading: 'いっぽん', ko: '1병 / 1자루 (긴 물건)', irregular: true },
      { id: 'ctr-l3', jp: '3本', reading: 'さんぼん', ko: '3병 / 3자루', irregular: true },
      { id: 'ctr-a1', jp: '1匹', reading: 'いっぴき', ko: '1마리 (작은 동물)', irregular: true },
      { id: 'ctr-a3', jp: '3匹', reading: 'さんびき', ko: '3마리', irregular: true },
      { id: 'ctr-s1', jp: '1枚 / 3枚', reading: 'いちまい / さんまい', ko: '1장 / 3장 (얇은 것)' },
      { id: 'ctr-b1', jp: '1冊 / 8冊', reading: 'いっさつ / はっさつ', ko: '1권 / 8권 (책)', irregular: true },
      { id: 'ctr-k1', jp: '1個 / 6個', reading: 'いっこ / ろっこ', ko: '1개 / 6개 (작은 물건)', irregular: true },
      { id: 'ctr-d1', jp: '1台', reading: 'いちだい', ko: '1대 (기계·차량)' },
    ],
  },
  {
    id: 'family',
    label: '가족 호칭',
    guide: '남에게 내 가족을 말할 때(앞)와 남의 가족을 부르거나 높일 때(뒤)를 구분해서 씁니다.',
    items: [
      { id: 'fam-f', jp: '父 / お父さん', reading: 'ちち / おとうさん', ko: '아버지 (내 아버지 / 남의 아버지)', irregular: true },
      { id: 'fam-m', jp: '母 / お母さん', reading: 'はは / おかあさん', ko: '어머니 (내 어머니 / 남의 어머니)', irregular: true },
      { id: 'fam-ob', jp: '兄 / お兄さん', reading: 'あに / おにいさん', ko: '형·오빠 (내 형 / 남의 형)', irregular: true },
      { id: 'fam-os', jp: '姉 / お姉さん', reading: 'あね / おねえさん', ko: '누나·언니 (내 누나 / 남의 누나)', irregular: true },
      { id: 'fam-yb', jp: '弟 / 弟さん', reading: 'おとうと / おとうとさん', ko: '남동생' },
      { id: 'fam-ys', jp: '妹 / 妹さん', reading: 'いもうと / いもうとさん', ko: '여동생' },
      { id: 'fam-gf', jp: '祖父 / おじいさん', reading: 'そふ / おじいさん', ko: '할아버지' },
      { id: 'fam-gm', jp: '祖母 / おばあさん', reading: 'そぼ / おばあさん', ko: '할머니' },
      { id: 'fam-h', jp: '夫 / ご主人', reading: 'おっと / ごしゅじん', ko: '남편', irregular: true },
      { id: 'fam-w', jp: '妻 / 奥さん', reading: 'つま / おくさん', ko: '아내', irregular: true },
      { id: 'fam-all', jp: '家族 / ご家族', reading: 'かぞく / ごかぞく', ko: '가족 / 가족분들' },
    ],
  },
  {
    id: 'position',
    label: '위치 · 방향 · 계절',
    guide: '길 묻기나 물건 위치를 설명할 때 바로 튀어나와야 하는 기본 어휘입니다.',
    items: [
      { id: 'pos-up', jp: '上 / 下', reading: 'うえ / した', ko: '위 / 아래' },
      { id: 'pos-fb', jp: '前 / 後ろ', reading: 'まえ / うしろ', ko: '앞 / 뒤' },
      { id: 'pos-rl', jp: '右 / 左', reading: 'みぎ / ひだり', ko: '오른쪽 / 왼쪽' },
      { id: 'pos-io', jp: '中 / 外', reading: 'なか / そと', ko: '안 / 밖' },
      { id: 'pos-next', jp: '隣 / 横', reading: 'となり / よこ', ko: '바로 옆 / 옆(측면)' },
      { id: 'pos-near', jp: '近く / 遠く', reading: 'ちかく / とおく', ko: '근처 / 먼 곳' },
      { id: 'pos-e', jp: '東', reading: 'ひがし', ko: '동쪽' },
      { id: 'pos-w', jp: '西', reading: 'にし', ko: '서쪽' },
      { id: 'pos-s', jp: '南', reading: 'みなみ', ko: '남쪽' },
      { id: 'pos-n', jp: '北', reading: 'きた', ko: '북쪽' },
      { id: 'pos-sp', jp: '春 / 夏', reading: 'はる / なつ', ko: '봄 / 여름' },
      { id: 'pos-au', jp: '秋 / 冬', reading: 'あき / ふゆ', ko: '가을 / 겨울' },
    ],
  },
];

export const allBasicItems: BasicItem[] = basicGroups.flatMap(group => group.items);

export function buildBasicsQuiz(
  scope: 'all' | 'irregular' | string,
  size = 10,
): QuizQuestion[] {
  const pool =
    scope === 'all'
      ? allBasicItems
      : scope === 'irregular'
        ? allBasicItems.filter(item => item.irregular)
        : (basicGroups.find(group => group.id === scope)?.items ?? allBasicItems);

  const usable = pool.length >= 4 ? pool : allBasicItems;
  const picked = shuffle(usable).slice(0, Math.min(size, usable.length));

  return picked.map((item): QuizQuestion => {
    // 같은 그룹 안에서 먼저 오답 후보를 뽑아 난이도를 적절히 유지
    const sameGroup = basicGroups.find(g => g.items.some(x => x.id === item.id))?.items ?? allBasicItems;
    const wrong: string[] = [];
    for (const cand of [...shuffle(sameGroup), ...shuffle(allBasicItems)]) {
      if (wrong.length >= 3) break;
      if (cand.id === item.id || cand.reading === item.reading || wrong.includes(cand.reading)) continue;
      wrong.push(cand.reading);
    }
    const opts = shuffle([item.reading, ...wrong]);
    return {
      kind: 'choice',
      itemId: `b:${item.id}`,
      title: `「${item.ko}」의 일본어 읽기는?`,
      prompt: { word: item.jp },
      options: opts.map(text => ({ text, jp: true })),
      answer: opts.indexOf(item.reading),
    };
  });
}
