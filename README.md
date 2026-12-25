# 배틀 싸이언서 (Battle Sciencer)

위대한 과학자들이 자신의 이론과 발견으로 싸우는 실시간 3D 대전 게임입니다.  
PC와 모바일 브라우저에서 바로 실행할 수 있으며, Vercel 정적 호스팅과 Supabase Realtime 기반 1:1 / 3:3 온라인 대전을 지원합니다.

- **라이브 배포**: https://battle-sciencer.vercel.app/
- **로컬 실행**: `게임 실행.bat` 더블클릭 (`python tools/start_game.py`)

---

## 프로젝트 파일 구조

```text
배틀싸이언서/
├─ index.html              # 메인 진입 HTML, PWA/OG 메타, 모달/터치 UI 마크업
├─ style.css               # 타이틀, 선택창, 온라인 로비, 결과창, 모바일 반응형 스타일
├─ game.js                 # 전투 시뮬레이션, AI, 상태 배지, 입력(키보드/터치), HUD
├─ academy.js              # 15인 과학자 메타데이터(이름, 컬러, 대사, 스킬 설명/쿨타임)
├─ arena3d.js              # Three.js 실시간 3D 경기장, GLB 모델 로더, 관절 애니메이션
├─ arena3d.offline.js      # file:// 오프라인 단독 실행용 번들 (npm run offline 생성)
├─ battle-effects.js       # 평타/스킬 2D 월드 오버레이 이펙트
├─ finales.js              # 궁극기 전용 연출 (볼류메트릭 폭발, 주기율표, 분신 등)
├─ battle-audio.js         # 효과음 풀링 재생
├─ net.js                  # Supabase Realtime 기반 1:1 · 3:3 온라인 동기화
├─ supabase-config.js      # Supabase Project URL / Anon Key 설정
├─ manifest.webmanifest    # 모바일 홈 화면 설치(PWA) 매니페스트
├─ sw.js                   # 네트워크 우선 서비스 워커
├─ vendor/                 # Three.js 및 GLTFLoader
├─ utils/                  # SkeletonUtils, BufferGeometryUtils
├─ assets/
│  ├─ models/              # 캐릭터 3D GLB 모델 및 Blender 원본(.blend, gitignore 제외)
│  ├─ sfx/                 # 스킬/타격 효과음(.wav)
│  ├─ *-cutin.png          # 캐릭터별 16:9 궁극기 컷인 일러스트
│  ├─ icon-192.png, 512    # PWA 앱 아이콘
│  └─ og-banner.png        # 사이트 공유 간판 배너
└─ tools/
   ├─ start_game.py        # 로컬 테스트 서버 실행기
   ├─ build-offline.mjs    # arena3d.offline.js 빌드 스크립트 (npm run offline)
   ├─ balance.mjs          # 1:1 및 3:3 전체 캐릭터 자동 밸런스 시뮬레이션
   ├─ model_parts.py       # Blender 공용 메시/관절 빌더
   └─ create_*.py          # 캐릭터별 Blender 3D 모델 생성 스크립트
```

---

## 조작법

- **PC**: `WASD` 이동 · `숫자 패드 7`(평타) / `8`(스킬 1) / `9`(스킬 2) / `6`(궁극기) · `Esc` 일시정지 *(설정에서 키 변경 가능)*
- **모바일**: 가상 조이스틱 + 4개 터치 스킬 버튼 *(설정에서 크기·위치 직접 조절 가능)*
