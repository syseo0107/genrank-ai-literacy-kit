# AI 리터러시 실습 키트

**같은 질문, AI 6곳의 다른 답.** GenRank.com이 매주 ChatGPT·네이버 AI 브리핑·Claude·Gemini·구글 AI 개요·네이버 AI탭에 똑같이 던지는 질문과 그 답을 가져와, 강사·교사가 바로 인쇄해 쓰는 **AI 리터러시 수업 활동지**로 바꿔 줍니다.

- 배포 주소: https://uxdbea.com/genrank-ai-literacy-kit/ (GitHub Pages, `main`에 올리면 자동 배포)
- 데이터 출처: [GenRank.com](https://www.genrank.com/ko-kr)

## 왜 만들었나

AI 활용 수업을 하면 "AI 답을 그대로 믿지 마세요"라고 말하게 됩니다. 하지만 말로는 잘 와닿지 않습니다. 같은 질문에 AI마다 1위가 다르고, 어떤 AI는 이름을 하나도 대지 않고, 출처가 쇼핑몰 글인 경우도 있다는 걸 **실제 데이터로 눈앞에 보여 줄 때** 비로소 수강생이 직접 확인하는 습관을 갖기 시작합니다.

GenRank.com에서는 순위를 볼 수 있습니다. 이 키트는 그 데이터를 **수업 자료**로 바꿉니다.

## 무엇을 하나

질문마다 한 페이지가 있고, 페이지마다 아래가 들어 있습니다.

| 구성 | 내용 |
|---|---|
| AI 답 비교 카드 | AI 6곳이 말한 이름(나온 순서), 출처 수와 사이트 |
| 입문 활동지 (20분) | 예측 → 1위 비교 → 왜 다를까 → 오늘의 약속 |
| 기본 활동지 (30분) | 3위까지 비교 → 출처 탐정(출처 종류 분류) → 출처 하나 직접 열어 보기 |
| 심화 활동지 (45분) | 4주 동안 답이 바뀌는지 → 묻는 방식 바꿔 직접 실험 → 나만의 확인 목록 |
| 강사용 해설 | 정답과 근거 숫자, 이야기 나눌 거리, 진행 순서 |

- 활동지는 A4로 인쇄됩니다. 탭을 고르고 인쇄하면 그 활동지만 나옵니다.
- 건강·금융 주제에는 "추천이 아니며 전문가·공식 안내를 확인하라"는 안내가 자동으로 붙습니다.
- 활동지 내용은 AI가 만들지 않습니다. GenRank.com 데이터에서 규칙으로 계산합니다. 그래서 숫자가 틀리거나 지어낸 문장이 들어가지 않습니다.
- 수강생 개인정보를 받거나 저장하지 않습니다.

## 쓰는 GenRank.com API

| 엔드포인트 | 쓰는 곳 |
|---|---|
| `GET /models` | AI 서비스 목록과 이름 |
| `GET /categories?q=` | 수업 주제(카테고리) 찾기 |
| `GET /categories/{key}/questions` | 카테고리별 대표 질문 고르기 |
| `GET /questions/results` | AI별 답변, 언급된 이름과 순서, 인용 출처, 최근 4주 기록 |

## 직접 돌려 보기

Node.js 20.6 이상이 필요합니다. 패키지 설치는 없습니다.

```bash
cp .env.example .env        # GENRANK_API_KEY=grk_... 입력 (https://www.genrank.com/api-key)
npm run fetch               # 이번 주 데이터 받기 → data/questions.json
npm run build               # 정적 사이트 만들기 → dist/
npm test                    # 분석 규칙 확인
```

- `data/questions.json`이 없으면 `data/sample.json`(공개 페이지에서 옮겨 적은 질문 1개)으로 미리보기를 만들고, 검색엔진에 노출하지 않습니다.
- API 키는 `.env`에만 두며 저장소에 올리지 않습니다. 사이트는 미리 받아 둔 데이터로 만든 정적 페이지라서, 방문자가 늘어도 API를 부르지 않습니다.
- GenRank.com 순위는 일주일에 한 번 바뀝니다. 저장소에 `GENRANK_API_KEY` 시크릿을 넣어 두면 GitHub Actions가 매주 화요일 오전에 새 데이터를 받아 다시 배포합니다. Actions 화면에서 "Run workflow"로 바로 돌릴 수도 있습니다.

## 구조

```
data/topics.json        수업 주제 묶음(카테고리 이름)
scripts/fetch-data.mjs  GenRank.com API → data/questions.json
src/worksheet.mjs       분석 규칙과 활동지 HTML
scripts/build.mjs       정적 페이지, sitemap.xml, robots.txt
src/style.css, page.js  화면·인쇄 스타일, 탭 전환
```

## 만들 때 쓴 도구

- Claude Code: 코드 작성과 화면·인쇄 점검을 함께 했습니다. 기획, 수업 활동 설계, 최종 판단은 강사인 제가 했습니다.

## 데이터 이용

GenRank.com 데이터는 [이용약관 3조](https://www.genrank.com/terms#data-license)에 따라 출처를 밝히고 씁니다. 모든 페이지와 활동지에 "출처: GenRank.com"과 원본 질문 페이지 링크가 있습니다. 이 키트는 어떤 브랜드도 추천하거나 보증하지 않습니다.
