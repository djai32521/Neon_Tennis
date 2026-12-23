# 🎾 네온 테니스 (Neon Tennis)

> **Google AI Studio · Gemini API + Three.js**로 만든 무료 3D 아케이드 테니스 게임
> 네온 빛 코트에서 AI 라이벌과 7점 타이브레이크 한 판 승부! 라이벌의 성격·능력치·도발 대사는 Gemini가 만들고, 경기가 끝나면 AI 코치가 내 플레이를 분석해 줍니다.

**🔗 바로 플레이:** https://djai32521.github.io/Neon_Tennis/
**🧪 데모 모드(API 키 없이 모든 AI 기능 체험):** https://djai32521.github.io/Neon_Tennis/?demo

![네온 테니스 게임 화면](docs/game_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 🌃 네온 3D 코트 | Three.js로 그린 규격 단식 코트(23.77×8.23m), 발광 라인·네트, 와이어프레임 스카이라인, 신스웨이브 태양 |
| 🎾 아케이드 물리 | 중력·바운드·네트 판정, 목표 지점과 비행 시간으로 타구 속도를 역산해 네트를 넘기는 궤적 |
| 🎯 타이밍 타격 | 공이 몸 앞에 왔을 때 치면 **PERFECT**(더 빠른 공), 치는 순간 누른 방향으로 코스 조절, 로브 |
| 🤖 AI 라이벌 생성 | 콘셉트(예: "탁구 고수 할아버지")를 적으면 Gemini가 이름·소개·스타일·색·능력치(속도/파워/정확/공격)·도발 대사를 **구조화 출력(JSON)**으로 생성 → 상대 AI의 이동 속도, 공 속도, 범실률, 코스 선택에 그대로 반영 |
| 📋 AI 코치 분석 | 경기 기록(득점·위너·범실·네트·PERFECT·랠리 길이)을 Gemini가 분석해 등급·강점·보완점·추천 연습 제시 |
| 📷 웹캠 스윙(선택) | 카메라 앞에서 손을 휘두르면 스윙(프레임 차이 동작 감지, 이동은 자동). 영상은 기기 밖으로 나가지 않음 |
| 🕹️ 조작 | 키보드(←/→·A/D·Space·Shift) / 마우스(이동·클릭·우클릭 로브) / 터치(드래그 + 스윙·로브 버튼) |
| 🔊 효과음 | 음원 파일 없이 WebAudio로 합성 |
| 🌐 한국어 / English | 기본 한국어, 상단 버튼으로 전환 (`?lang=en`) |
| 🔒 개인정보 | 서버 없음. API 키는 브라우저 localStorage에만 저장 |

## 사용 방법

1. 키 없이도 기본 라이벌 3명(볼트·마담 로브·TITAN-9) 중 하나를 골라 **🎾 경기 시작**.
2. AI 기능을 쓰려면 [Google AI Studio](https://aistudio.google.com/apikey)에서 **Get API key → Create API key**로 무료 키를 발급합니다.
3. 오른쪽 위 **API 키** 버튼에 붙여넣고 모델을 고릅니다. (기본 `gemini-4-neon` · 최고 성능 `gemini-4-carbon` · 가벼운 `gemini-helium` · 직접 입력)
4. 라이벌 콘셉트를 적고 **✨ AI로 라이벌 만들기** → 경기 → 끝나면 **분석 받기**.

## 핵심 코드 — Gemini가 만든 능력치가 상대 AI가 된다

```js
const RIVAL_SCHEMA = {
  type: "OBJECT",
  properties: {
    name: { type: "STRING" }, title: { type: "STRING" }, intro: { type: "STRING" },
    style: { type: "STRING", enum: ["speed", "lob", "power", "baseline"] },
    color: { type: "STRING", enum: ["#00f0ff", "#ff3df2", "#c6ff3d", "#ffb020", "#7a5cff", "#ff4d6d", "#3dffb0", "#ffffff"] },
    speed: { type: "INTEGER" }, power: { type: "INTEGER" }, accuracy: { type: "INTEGER" }, aggression: { type: "INTEGER" },
    taunts: { type: "OBJECT", properties: { serve: { type: "ARRAY", items: { type: "STRING" } },
      win: { type: "ARRAY", items: { type: "STRING" } }, lose: { type: "ARRAY", items: { type: "STRING" } } } }
  }
};
// 능력치 → 게임 규칙
const moveSpeed = 3.2 + rival.speed * 0.55;                      // m/s
const shotSpeed = 15 + rival.power * 1.5;                        // m/s
const errorRate = 0.04 + (10 - rival.accuracy) * 0.022;          // 범실 확률
const width     = 0.35 + rival.aggression * 0.06;                // 사이드라인에 붙이는 정도
```

## 로컬 실행

빌드 과정이 없는 순수 HTML/CSS/JS 앱입니다. ES 모듈을 쓰므로 `file://`로 열지 말고 로컬 서버로 실행하세요.

```bash
git clone https://github.com/djai32521/Neon_Tennis.git
cd Neon_Tennis
npx serve .        # 또는 python -m http.server 8080
```

## 파일 구조

```
index.html   화면 구조 + SEO 메타태그 + JSON-LD + three.js importmap(0.160.0 고정)
app.js       Three.js 코트·선수·공, 타구 물리, 상대 AI, 웹캠 동작 감지, Gemini(라이벌 생성·코치 분석)
core.js      공통: 한/영 문구, Gemini REST 호출, API 키 대화상자(모델 선택), WebAudio 효과음
i18n.js      한국어/영어 문구 + 기본 라이벌 + 데모 데이터
styles.css   네온 스타일 (반응형, 모바일 터치 버튼)
```

## 시리즈: AI Studio 게임 31선

6번째 게임입니다. 전체 목록과 다른 게임은 블로그와 [GitHub 프로필](https://github.com/djai32521)에서 확인하세요.

## 라이선스

MIT

---

### English

**Neon Tennis** — a free 3D arcade tennis game built with Google AI Studio (Gemini API) and Three.js. Play a 7-point tiebreak on a glowing neon court. Describe a rival concept and Gemini creates the character as structured JSON — name, style, color, speed/power/accuracy/aggression stats and taunts — which directly drive the opponent AI. After the match, Gemini acts as your coach and reviews your stats. Keyboard, mouse and touch controls, plus an optional webcam swing (on-device motion detection). Playable without an API key; `?demo` shows every AI feature with pre-generated results. Default model `gemini-4-neon`. Korean by default, English via the top-right toggle.
