# vworld_rok AI Handoff

이 문서는 새 Codex/AI 채팅세션이 `C:\dev\workspace-source\vworld_rok` 프로젝트 맥락을 빠르게 잡기 위한 인수인계 메모입니다.

## 프로젝트 한 줄 요약

`vworld_rok`는 Spring Boot + JSP + VWorld/Cesium 기반 해양 상황도 프로젝트입니다. 기존 `vworld`의 전역 해양 마스크, 대한민국 1000NM 바다 반경, 북극항로, 샘플 선박/AIS 선박 기능을 유지하면서, 포항/영일만항 군사 시나리오용 레이어를 추가 중입니다.

## 실행/데이터 기본값

- 프로젝트 루트: `C:\dev\workspace-source\vworld_rok`
- 런타임 데이터 루트: `C:\dev\workspace-source\vworld_rok_data`
- 서버 포트: `8100`
- 설정 파일: `src/main/resources/application.properties`
- 전역 해양 마스크 manifest: `C:\dev\workspace-source\vworld_rok_data\global-ocean-hybrid\hybrid_ocean_manifest.json`
- 포항 TSS 원본 GeoJSON 폴더: `C:\dev\workspace-source\vworld_rok_data\pohang`

## 주요 진입점

- 메인 JSP/UI 구성: `src/main/webapp/WEB-INF/index.jsp`
- 전역 상태/URL/상수: `src/main/resources/static/js/vworld/app-state.js`
- 공통 유틸: `src/main/resources/static/js/vworld/shared-utils.js`
- 컨트롤 패널 UI 상태: `src/main/resources/static/js/vworld/control-panel.js`
- 전역 해양 마스크/대한민국 바다 반경: `src/main/resources/static/js/vworld/ocean-mask.js`, `src/main/java/com/demo/vworld/dynamic/NaturalEarthOceanTileService.java`
- 대한민국 중심 1000NM 선박 집계/강조: `src/main/resources/static/js/vworld/korea-radius.js`
- 북극항로: `src/main/resources/static/js/vworld/arctic-routes.js`, `src/main/resources/static/data/routes/arctic_routes.geojson`
- 샘플 선박/AIS 선박: `src/main/resources/static/js/vworld/ships.js`, `src/main/java/com/demo/vworld/ships/*`
- 드론: `src/main/resources/static/js/vworld/drones.js`, `src/main/resources/static/drone.glb`
- 개념 해빙: `src/main/resources/static/js/vworld/ice-concept.js`, `src/main/resources/static/data/ice/arctic_ice_concept.geojson`

## 포항/영일만항 시나리오 기능

### 1. 포항/영일만 TSS 레이어

- 프론트: `src/main/resources/static/js/vworld/pohang-tss.js`
- 백엔드 API: `src/main/java/com/demo/vworld/pohang/PohangTssController.java`
- 데이터: `C:\dev\workspace-source\vworld_rok_data\pohang`
- API URL: `/api/pohang/tss/{tseLNE,tssBND,tssLPT,twrTPT}.geojson`
- UI 위치: `index.jsp`의 `Yeongilman TSS` 섹션

데이터 파일 역할:

- `tssLPT.geojson`: TSS lane part 폴리곤
- `twrTPT.geojson`: two-way route part 폴리곤
- `tssBND.geojson`: TSS boundary 라인
- `tseLNE.geojson`: traffic separation line

### 2. 영일만 진입 항로

- 프론트: `src/main/resources/static/js/vworld/yeongil-entry-route.js`
- 데이터: `src/main/resources/static/data/routes/yeongil_entry_route.geojson`
- UI 위치: `index.jsp`의 `영일만 진입 항로` 섹션
- 북극항로와 비슷하게 중심선 + 좌우 폭 corridor polygon을 그립니다.
- `arctic-routes.js`의 route sampling/corridor helper를 재사용합니다.

현재 주요 좌표는 다두포 해상 진입점에서 호미곶 북쪽 바다를 거쳐 TSS 합류구역으로 들어가는 `LineString`입니다.

### 3. 영일만항 접안/하역 제1~4구역

- 프론트: `src/main/resources/static/js/vworld/yeongil-berth-zones.js`
- UI 위치: `index.jsp`의 `영일만항 접안 구역` 섹션
- 외부 GeoJSON이 아니라, 파일 상단의 `YEONGIL_BERTH_ZONE_DEFINITIONS` 배열에 좌표/중심점이 하드코딩되어 있습니다.
- 제1/제3구역은 `shape: "capsule"`이고 `center`, `heading`, `length`, `width`로 계산됩니다.
- 제2/제4구역은 `shape: "polygon"`이고 `coordinates` 배열을 직접 씁니다.

현재 이 구역들은 지도에는 표시되지만, 사용자가 보기에는 일부 좌표가 영일만항 바깥으로 밀려난 느낌이 있어 튜닝이 필요한 상태입니다. 좌표를 고치려면 우선 이 파일 상단의 `YEONGIL_BERTH_ZONE_DEFINITIONS`를 조정하세요.

## AIS Streaming 구조

- 백엔드가 AISStream WebSocket에 직접 연결합니다: `src/main/java/com/demo/vworld/ships/AisStreamClient.java`
- 프론트는 WebSocket에 직접 붙지 않고 `/api/ships/latest`를 polling합니다.
- AISStream은 기본 비활성입니다. `application.properties`에서 `AISSTREAM_ENABLED`와 `AISSTREAM_API_KEY` 환경변수를 사용합니다.
- 구독 BBOX는 `aisstream.bounding-boxes` 설정으로 서버 시작/재연결 시 구독 메시지에 실려 갑니다. 화면 이동마다 AISStream BBOX를 다시 보내는 구조가 아닙니다.

## 새 작업 시 주의

- 기존 기능을 깨지 말고 포항/영일만항 레이어는 별도 JS 파일로 유지하는 방향이 좋습니다.
- UI 버튼은 대부분 `index.jsp`에서 직접 함수명을 호출합니다. 새 기능을 추가하면 `index.jsp`, `app-state.js`, 기능별 JS, 필요 시 `control-panel.js`를 함께 확인하세요.
- Cesium overlay 높이는 `app-state.js`에 분리되어 있습니다. 겹침/z-fighting이 보이면 높이 상수를 먼저 보세요.
- 포항 TSS는 외부 데이터 폴더에서 백엔드가 서빙하고, 영일 진입 항로는 static GeoJSON이며, 선석 구역은 JS 하드코딩입니다. 셋을 혼동하지 마세요.
- 선석 구역 좌표 수정은 실제 항만 배치에 맞춰 시각 검증이 중요합니다. 수정 후 브라우저에서 `Berth Zones ON`, `Move to Berths`로 확인하세요.

## 새 채팅세션에 붙여넣을 프롬프트

```text
너는 지금부터 C:\dev\workspace-source\vworld_rok 프로젝트를 기준으로 작업해줘.

이 프로젝트는 Spring Boot + JSP + VWorld/Cesium 해양 상황도이고, 기존 vworld 기능을 유지하면서 포항/영일만항 군사 시나리오 기능을 추가 중이다.

핵심 맥락:
- 메인 UI는 src/main/webapp/WEB-INF/index.jsp.
- 전역 상태/URL/상수는 src/main/resources/static/js/vworld/app-state.js.
- 전역 해양 마스크와 대한민국 1000NM 바다 반경은 ocean-mask.js 및 NaturalEarthOceanTileService.java 쪽이다.
- 대한민국 중심 반경 안 선박 집계/강조는 korea-radius.js.
- 북극항로는 arctic-routes.js + static/data/routes/arctic_routes.geojson.
- 샘플 선박/AIS 선박은 ships.js 및 src/main/java/com/demo/vworld/ships/*.
- 포항/영일만항 TSS는 pohang-tss.js + PohangTssController.java + C:\dev\workspace-source\vworld_rok_data\pohang\*.geojson.
- 영일만 진입 항로는 yeongil-entry-route.js + static/data/routes/yeongil_entry_route.geojson.
- 영일만항 접안/하역 제1~4구역은 yeongil-berth-zones.js 상단의 YEONGIL_BERTH_ZONE_DEFINITIONS 배열에 하드코딩되어 있다. 현재 표시되긴 하지만 좌표가 약간 이상해서 영일만항 바깥으로 벗어나는 느낌이 있어 조정 대상이다.

작업할 때 기존 기능은 최대한 유지하고, 포항/영일만항 기능은 기존 분리 구조를 따라 별도 JS/상태 블록을 유지해줘. 변경 전에는 관련 파일을 먼저 읽고, 변경 후에는 가능하면 로컬 서버와 브라우저로 시각 확인해줘.
```
