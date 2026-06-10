var VWORLD_APP_CONFIG = window.VWORLD_APP_CONFIG || {};

/**************************************************************************
 * Shared global state and backend URL settings START
 **************************************************************************/
    // VWorld map wrapper. initMap()에서 생성되며, 일반 설정 변경 대상 X
    var map = null;

    // 실제 Cesium Viewer 객체.  VWorld 초기화 완료 후 ws3d.viewer로 주입
    var viewer = null;

    // 전 세계 바다 가림막 imagery layer 핸들. ON/OFF 함수에서 관리하므로 직접 수정 대상 X
    var globalOceanMaskLayer = null;

    // 대한민국 반경(바다만) imagery layer 핸들. 일반 대한민국 반경 원과 별도 모드
    var koreaOceanRadiusLayer = null;

    // 전 세계 바다 가림막 PNG 타일 API. 실제 URL은 index.jsp의 VWORLD_APP_CONFIG에서 주입
    var GLOBAL_OCEAN_MASK_TILE_URL = VWORLD_APP_CONFIG.globalOceanMaskTileUrl;

    // 전 세계 바다 가림막 데이터 상태/범위 확인용 debug API
    var GLOBAL_OCEAN_MASK_DEBUG_URL = VWORLD_APP_CONFIG.globalOceanMaskDebugUrl;

    // 대한민국 반경(바다만) PNG 타일 API. 백엔드에서 "바다 마스크 ∩ 대한민국 반경" 렌더링
    var KOREA_OCEAN_RADIUS_TILE_URL = VWORLD_APP_CONFIG.koreaOceanRadiusTileUrl;

    // 대한민국 반경(바다만) debug API. 중심점, 반경, 캐시 상태 확인용
    var KOREA_OCEAN_RADIUS_DEBUG_URL = VWORLD_APP_CONFIG.koreaOceanRadiusDebugUrl;

    // 전 세계 바다 가림막 타일 요청 최소 줌. 백엔드 sea.mask.global.min-zoom과 맞추는 값
    var GLOBAL_OCEAN_MASK_MIN_Z = 0;

    // 전 세계 바다 가림막 타일 요청 최대 줌. 백엔드 sea.mask.global.max-zoom과 다르면 특정 줌에서 빈 타일 발생 가능
    var GLOBAL_OCEAN_MASK_MAX_Z = 14;

    // 전 세계 바다 가림막 imagery layer 전체 투명도. 실제 PNG 색/알파는 application.properties의 sea.mask.global.fill-color도 함께 확인
    var GLOBAL_OCEAN_MASK_ALPHA = 1.0;

    // 대한민국 반경(바다만)은 전 세계 바다 가림막을 재사용하므로 기본 줌 범위 동일
    var KOREA_OCEAN_RADIUS_MIN_Z = GLOBAL_OCEAN_MASK_MIN_Z;
    var KOREA_OCEAN_RADIUS_MAX_Z = GLOBAL_OCEAN_MASK_MAX_Z;

    // debug API에서 데이터 범위를 못 받았을 때 쓰는 임시 표시 범위. 평상시에는 loadedEnvelopeLonLat 우선
    var GLOBAL_OCEAN_MASK_FALLBACK_WEST = 119.0;
    var GLOBAL_OCEAN_MASK_FALLBACK_SOUTH = 21.0;
    var GLOBAL_OCEAN_MASK_FALLBACK_EAST = 155.0;
    var GLOBAL_OCEAN_MASK_FALLBACK_NORTH = 47.0;

    /**************************************************************************
     * POHANG TSS LAYER STATE START
     * - 영일만/포항 TSS (교통분리체계) 오버레이
     * - 데이터: /api/pohang/tss/{tssLPT,tssBND,tseLNE,twrTPT}.geojson
     * - 렌더: pohang-tss.js
     **************************************************************************/
    // TSS GeoJSON API 베이스 URL
    var POHANG_TSS_BASE_URL = VWORLD_APP_CONFIG.pohangTssBaseUrl;
    // 디버그용 단일 레이어 URL (개발 시)
    var POHANG_TSS_DEBUG_URL = VWORLD_APP_CONFIG.pohangTssDebugUrl;
    // Cesium entity 목록 (레이어별 polygon/line/label)
    var pohangTssEntities = [];
    // 레이어키 → GeoJSON 캐시 (tssLPT, tssBND 등)
    var pohangTssGeoJsonByLayer = {};
    // flyTo용 west/south/east/north
    var pohangTssBounds = null;
    // 레이어 표시 여부
    var pohangTssVisible = false;
    // GeoJSON fetch 중 플래그
    var pohangTssLoading = false;
    // 기본 카메라 포커스 (bounds 없을 때)
    var POHANG_TSS_FOCUS = { lon: 129.455, lat: 36.056, height: 16500.0 };
    // "elevated" | "ground" — elevated 시 POHANG_TSS_HEIGHT 오프셋 적용
    var POHANG_TSS_RENDER_MODE = "elevated";
    // 레이어별 렌더 고도(m) — 저각도에서 떠 보이지 않게 1~3m 간격
    var POHANG_TSS_HEIGHT = {
        fill: 10.0,
        boundary: 11.0,
        laneLine: 12.0,
        outline: 12.0,
        arrow: 13.0,
        label: 20.0
    };
    // 레거시 호환 — 기본 entity 높이
    var POHANG_TSS_ENTITY_HEIGHT = POHANG_TSS_HEIGHT.fill;
    // TSS 방향 화살표 길이(m)
    var POHANG_TSS_ARROW_LENGTH_METERS = 520.0;
    /**************************************************************************
     * POHANG TSS LAYER STATE END
     **************************************************************************/

    /**************************************************************************
     * YEONGIL EXIT TSS STATE START
     * - 연일만항 북쪽 임시 퇴항 통항분리선 (전쟁 시나리오, S-57 비포함)
     * - 기존 포항 TSS GeoJSON을 좌우반전 복제해 새 중심에 배치
     * - 렌더: yeongil-exit-tss.js
     **************************************************************************/
    // Cesium entity 목록
    var yeongilExitTssEntities = [];
    // 레이어키 → 변환된 GeoJSON 캐시
    var yeongilExitTssGeoJsonByLayer = {};
    // flyTo용 bounds
    var yeongilExitTssBounds = null;
    // 레이어 표시 여부
    var yeongilExitTssVisible = false;
    // 데이터 로드/변환 중 플래그
    var yeongilExitTssLoading = false;
    // 복제 후 옮겨놓을 새 TSS 중심 좌표
    //var YEONGIL_EXIT_TSS_CENTER = { lon: 129.4393, lat: 36.12446 };
    var YEONGIL_EXIT_TSS_CENTER = { lon: 129.449286, lat: 36.131741 };
    // 좌우반전(동-서 미러) 여부 — 기존 TSS 대비 반전
    var YEONGIL_EXIT_TSS_MIRROR = true;
    // 전체 크기 배율 (1.0 = 원본 동일, 작게 하려면 낮춤)
    var YEONGIL_EXIT_TSS_SCALE = 1.2;
    // 추가 회전(°, 시계방향) — 필요 시 미세 조정용
    var YEONGIL_EXIT_TSS_ROTATION_DEG = 0.0;
    // 기본 카메라 포커스 (bounds 없을 때)
    var YEONGIL_EXIT_TSS_FOCUS = { lon: 129.4393, lat: 36.12446, height: 12000.0 };
    // "elevated" | "ground"
    var YEONGIL_EXIT_TSS_RENDER_MODE = "elevated";
    // 레이어별 렌더 고도(m)
    var YEONGIL_EXIT_TSS_HEIGHT = {
        fill: 11.0,
        boundary: 12.0,
        laneLine: 13.0,
        outline: 13.0,
        arrow: 14.0,
        label: 21.0
    };
    // 방향 화살표 길이(m)
    var YEONGIL_EXIT_TSS_ARROW_LENGTH_METERS = 350.0;
    /**************************************************************************
     * YEONGIL EXIT TSS STATE END
     **************************************************************************/

    
    /**************************************************************************
     * YEONGIL ENTRY ROUTE STATE START
     * - 다두포 → TSS 합류 진입 항로
     * - 렌더: yeongil-entry-route.js
     **************************************************************************/
    // GeoJSON 경로 (yeongil_entry_route.geojson)
    var YEONGIL_ENTRY_ROUTE_URL = VWORLD_APP_CONFIG.yeongilEntryRouteUrl;
    // 중심선·waypoint·라벨 entity
    var yeongilEntryRouteEntities = [];
    // corridor fill·경계선 entity (별도 배열 — 재그리기 시 일괄 제거)
    var yeongilEntryCorridorEntities = [];
    // fetch 후 캐시된 GeoJSON
    var yeongilEntryRouteGeoJson = null;
    // flyTo용 bounds
    var yeongilEntryRouteBounds = null;
    // 레이어 표시 여부
    var yeongilEntryRouteVisible = false;
    // GeoJSON 로드 중
    var yeongilEntryRouteLoading = false;
    // 기본 카메라 포커스
    var YEONGIL_ENTRY_ROUTE_FOCUS = { lon: 129.535, lat: 36.055, height: 22000.0 };
    // corridor 샘플링 간격(m) — arctic-routes.js buildSampledRoutePoints
    var YEONGIL_ENTRY_ROUTE_SAMPLE_STEP_METERS = 200.0;
    // corridor 스무딩 반복 횟수
    var YEONGIL_ENTRY_ROUTE_SMOOTHING_ITERATIONS = 1;
    // corridor 채움 polygon 고도
    var YEONGIL_ENTRY_ROUTE_FILL_HEIGHT_METERS = 16.0;
    // corridor 좌/우 경계선 고도
    var YEONGIL_ENTRY_ROUTE_BOUNDARY_HEIGHT_METERS = 18.0;
    // 항로 중심선 polyline 고도
    var YEONGIL_ENTRY_ROUTE_CENTERLINE_HEIGHT_METERS = 19.0;
    // waypoint 점 고도
    var YEONGIL_ENTRY_ROUTE_WAYPOINT_HEIGHT_METERS = 22.0;
    // 항로명 라벨 고도
    var YEONGIL_ENTRY_ROUTE_LABEL_HEIGHT_METERS = 28.0;
    /**************************************************************************
     * YEONGIL ENTRY ROUTE STATE END
     **************************************************************************/

    /**************************************************************************
     * YEONGIL SHIP WAITING ZONE STATE START
     * - 진입 항로 ~ TSS 사이 원형 선박 대기구역
     * - 렌더: yeongil-waiting-zone.js
     **************************************************************************/
    // polygon·outline·콜아웃·라벨 entity
    var yeongilWaitingZoneEntities = [];
    // 레이어 표시 여부
    var yeongilWaitingZoneVisible = false;
    // 구역 중심 WGS84 (진입항로 waypoint 제거로 열린 공간)
    var YEONGIL_WAITING_ZONE_CENTER = { lon: 129.492234, lat: 36.078503 };
    // UI 기본 반경(NM) — index.jsp input value가 실제 기본값
    var YEONGIL_WAITING_ZONE_DEFAULT_RADIUS_NM = 0.75;
    // fill/outline/콜아웃선/텍스트라벨 고도(m) — callout·label 분리
    var YEONGIL_WAITING_ZONE_HEIGHT = {
        fill: 17.0,
        outline: 19.0,
        callout: 19.0,
        label: 46.0
    };
    /**************************************************************************
     * YEONGIL SHIP WAITING ZONE STATE END
     **************************************************************************/

    /**************************************************************************
     * YEONGIL SAFE ZONE STATE START
     * - 영일만항 밖 원형 안전구역 (시나리오 가이드)
     * - 렌더: yeongil-safe-zone.js (대기구역·Codex 원형주석과 분리)
     **************************************************************************/
    // polygon·outline·콜아웃·라벨 entity
    var yeongilSafeZoneEntities = [];
    // 레이어 표시 여부
    var yeongilSafeZoneVisible = false;
    // 구역 중심 WGS84
    //var YEONGIL_SAFE_ZONE_CENTER = { lon: 129.479655, lat: 36.136822 };
    var YEONGIL_SAFE_ZONE_CENTER = { lon: 129.490209, lat: 36.162836 };
    // UI 기본 반경(NM)
    var YEONGIL_SAFE_ZONE_DEFAULT_RADIUS_NM = 0.75;
    // 콜아웃 시작 방위(°) — 원 둘레 출발점 (90°=3시)
    var YEONGIL_SAFE_ZONE_CALLOUT_BEARING = 70.0;
    // knee 방위 = CALLOUT_BEARING + 이 값 (음수면 북쪽으로 당김)
    var YEONGIL_SAFE_ZONE_CALLOUT_KNEE_BEARING_OFFSET = -15.0;
    // knee → end 구간 방위 (90°=3시 동쪽 수평)
    var YEONGIL_SAFE_ZONE_CALLOUT_END_BEARING = 80.0;
    // fill/outline/콜아웃선/텍스트라벨 고도(m) — callout·label 분리
    var YEONGIL_SAFE_ZONE_HEIGHT = {
        fill: 17.0,
        outline: 19.0,
        callout: 19.0,
        label: 146.0
    };
    /**************************************************************************
     * YEONGIL SAFE ZONE STATE END
     **************************************************************************/

    /**************************************************************************
     * YEONGIL BERTH ZONE STATE START
     * - 영일만항 내 접안/적재 제1~4구역 (시나리오 가이드)
     * - 구역 정의: yeongil-berth-zones.js YEONGIL_BERTH_ZONE_DEFINITIONS
     **************************************************************************/
    // 4구역 polygon·outline·라벨 entity
    var yeongilBerthZoneEntities = [];
    // 레이어 표시 여부
    var yeongilBerthZoneVisible = false;
    // flyTo용 bounds (구역 생성 시 누적)
    var yeongilBerthZoneBounds = null;
    // 기본 카메라 포커스 — 영일만항 부두 일대
    var YEONGIL_BERTH_ZONE_FOCUS = { lon: 129.43480, lat: 36.11145, height: 5200.0 };
    // fill/outline/라벨 고도(m) — 해양 마스크 바로 위에 얇게 쌓아 과한 공중 부유감을 줄임
    var YEONGIL_BERTH_ZONE_HEIGHT = {
        fill: 4.0,
        outline: 5.5,
        label: 14.0
    };
    /**************************************************************************
     * YEONGIL BERTH ZONE STATE END
     **************************************************************************/

    /**************************************************************************
     * YEONGIL BERTH STATIC SHIP STATE START
     * - 제1~4구역 배경용 정박 선박 모델
     * - 렌더: yeongil-berth-static-ships.js
     **************************************************************************/
    // cargo/작업선 느낌의 ship1.glb 모델 URL
    var SHIP1_MODEL_URL = VWORLD_APP_CONFIG.shipCargoModelUrl
        || ((VWORLD_APP_CONFIG.contextPath || "") + "/ship1.glb");
    // 정박 배경 선박 entity 목록
    var yeongilBerthStaticShipEntities = [];
    // 선석 배경 선박 표시 여부
    var yeongilBerthStaticShipsVisible = false;
    // 선석 polygon보다 한 단계 위에 모델을 둔다. 해양마스크 < 선석 polygon < 정박 선박 순서
    var YEONGIL_BERTH_STATIC_SHIP_HEIGHT_METERS = 8.5;
    // 멀리서만 아주 살짝 보정하고, 확대 시에는 실제 scale에 가까운 작은 정박선으로 보이게 한다.
    var YEONGIL_BERTH_STATIC_SHIP_MINIMUM_PIXEL_SIZE = 8;
    var YEONGIL_BERTH_STATIC_SHIP_MAXIMUM_SCALE = 28;
    /**************************************************************************
     * YEONGIL BERTH STATIC SHIP STATE END
     **************************************************************************/

    /**************************************************************************
     * Arctic route layer state START (GeoJSON LineString overlay)
     **************************************************************************/
    // 북극항로 GeoJSON 경로. 파일 위치 변경 시 index.jsp의 arcticRoutesUrl도 같이 확인
    var ARCTIC_ROUTES_URL = VWORLD_APP_CONFIG.arcticRoutesUrl;

    // 북극항로 중심선 entity 목록. ON/OFF 시 생성/삭제되는 런타임 상태
    var arcticRouteEntities = [];

    // 북극항로 폭 폴리곤/경계선 entity 목록. 항로폭 설정 변경 시 재생성
    var arcticCorridorEntities = [];

    // 로드된 북극항로 원본 GeoJSON 캐시. 파일 재읽기 최소화용 내부 상태
    var arcticRouteGeoJson = null;

    // 북극항로 그룹별 표시 여부. nsr/nwp/tsr/abr 키는 GeoJSON properties.arctic_group과 매칭
    var arcticGroupEnabled = { nsr: false, nwp: false, tsr: false, abr: false };

    // 항로별 카메라 이동 범위 캐시. GeoJSON 좌표 변경 시 런타임에서 다시 계산
    var arcticGroupBounds = { nsr: null, nwp: null, tsr: null, abr: null };

    // 북극항로 레이어가 하나라도 켜졌는지 보는 보조 상태
    var arcticRouteVisible = false;

    // 해리(NM) -> 미터 변환 공통 상수. 백엔드/GIS 계산과 같은 값 유지
    var NAUTICAL_MILE_METERS = 1852.0;

    /**************************************************************************
     * Arctic route layer state END
     **************************************************************************/

    /**************************************************************************
     * Korea 1000NM radius layer state START (independent Cesium ellipse overlay)
     **************************************************************************/
    // 대한민국 반경 원 중심 좌표. 변경 시 NaturalEarthOceanTileService.java의 KOREA_RADIUS_CENTER_*도 같이 맞춰야 바다만 반경과 일치
    var KOREA_NM_CIRCLE_CENTER = { lon: 127.75, lat: 36.65 };

    // 대한민국 반경 원 기본 반경(NM). UI input 기본값과 같이 맞춰두는 값
    var KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM = 1000.0;

    // 대한민국 반경 원 기본 투명도. UI input 기본값, 바다만 반경 기본 투명도와 같이 관리
    var KOREA_NM_CIRCLE_DEFAULT_ALPHA = 0.25;

    // Cesium ellipse 원을 지표보다 띄우는 높이. 너무 낮으면 지형/타일과 z-fighting 가능
    var KOREA_NM_CIRCLE_HEIGHT_METERS = 12000.0;

    // geodesic 보조 계산용 원 분할 수. 클수록 원은 부드럽지만 계산량 증가
    var KOREA_NM_CIRCLE_SEGMENTS = 360;

    // 선박이 원 경계에 거의 걸친 경우 카운트 오차를 줄이는 거리 허용값
    var KOREA_NM_CIRCLE_BOUNDARY_TOLERANCE_METERS = 350.0;

    // 카메라가 지구 반대편으로 넘어갔을 때 원이 비쳐 보이지 않도록 숨기는 여유 각도
    var KOREA_NM_CIRCLE_VISIBILITY_MARGIN_DEGREES = 12.0;

    // 원 안 선박 기본 강조색. UI color input 기본값과 같이 관리
    var KOREA_NM_CIRCLE_SHIP_INSIDE_COLOR = "#ffcc00";

    // 대한민국 반경 원 entity 목록. removeKoreaNmCircle()이 이 목록 기준으로 제거
    var koreaNmCircleEntities = [];

    // 일반 대한민국 반경 원 표시 여부. 바다만 반경과 상호 배타
    var koreaNmCircleVisible = false;

    // 카메라 위치에 따른 원 표시/숨김 preRender hook 설치 여부. 중복 설치 방지용
    var koreaNmCircleVisibilityHookInstalled = false;

    /**************************************************************************
     * Korea 1000NM radius layer state END
     **************************************************************************/

    /**************************************************************************
     * Arctic corridor drawing option state START
     **************************************************************************/
    // 항로 폭 폴리곤 생성 시 중심선 샘플링 간격. 작을수록 부드럽지만 entity 생성량 증가
    var ARCTIC_ROUTE_SAMPLE_STEP_METERS = 5000.0;

    // 항로 면을 짧은 사각 폴리곤으로 쪼개 그릴 때 쓰는 샘플 간격.
    // 너무 길면 꺾임부가 투박하고, 너무 짧으면 entity가 많아져 성능 부담 생김.
    // 항로 폭 폴리곤 좌표 smoothing 반복 횟수. 높이면 꺾임은 줄지만 실제 좌표와 더 멀어질 수 있음
    var ARCTIC_ROUTE_SMOOTHING_ITERATIONS = 1;

    // 항로 폭 면 높이. 너무 낮으면 지구 표면/해양 마스크와 z-fighting이 생겨 면이 찢겨 보임
    var ARCTIC_ROUTE_FILL_HEIGHT_METERS = 1200.0;

    // 항로 경계선/중심선 높이. fill보다 조금만 높이고 선박 마커 220m보다는 낮게 유지
    var ARCTIC_ROUTE_BOUNDARY_HEIGHT_METERS = 1400.0;

    // 항로 waypoint 점 높이. 경계선보다 살짝 위, 선박 마커보다는 아래
    var ARCTIC_ROUTE_WAYPOINT_HEIGHT_METERS = 1800.0;

    // 항로 라벨 높이. 라벨은 읽기 쉬워야 해서 항로 면보다 높지만 선박 표식과 과하게 겹치지 않게 제한
    var ARCTIC_ROUTE_LABEL_HEIGHT_METERS = 3200.0;
    /**************************************************************************
     * Arctic corridor drawing option state END
     **************************************************************************/

    /**************************************************************************
     * Ship prototype and AIS vessel state START (Cruiseship.glb + live AIS points)
     **************************************************************************/
    // 선박 GLB 모델 URL. 파일명 변경 시 index.jsp의 shipModelUrl 또는 static 파일명도 같이 확인
    var SHIP_MODEL_URL = VWORLD_APP_CONFIG.shipModelUrl;

    // 샘플 선박 후보 항로가 바다 위인지 검증하는 백엔드 API. 전 세계 바다 마스크 기준
    var SHIP_ROUTE_CHECK_URL = VWORLD_APP_CONFIG.shipRouteCheckUrl;

    // AIS 최신 선박 목록 API. 운영 데이터로 교체할 때 프론트는 이 응답 구조만 유지하면 변경 폭 감소
    var AIS_SHIP_LATEST_URL = VWORLD_APP_CONFIG.aisShipLatestUrl;

    // AIS 연결/수신 상태 확인 API
    var AIS_SHIP_STATUS_URL = VWORLD_APP_CONFIG.aisShipStatusUrl;

    // 선택 AIS 선박의 최근 항적 조회 API 템플릿. {vesselId} 자리에 URL 인코딩된 선박 id를 넣음
    var AIS_SHIP_TRACK_URL_TEMPLATE = VWORLD_APP_CONFIG.aisShipTrackUrlTemplate;

    // 현재 생성된 샘플 선박 상태 배열. "로드된 전체 선박" 카운트가 이 길이 사용
    var shipFleet = [];

    // 샘플 선박 애니메이션 setInterval 핸들. 속도/갱신 주기는 shipTickSeconds 기준
    var shipTimer = null;

    // 비동기 항로 검증 중 이전 시작 요청의 늦은 완료를 무시하기 위한 토큰
    var shipStartToken = 0;

    // 샘플 선박 삼각형 marker BillboardCollection. 대량 선박 성능을 위해 entity 대신 primitive 사용
    var shipPointCollection = null;

    // 샘플 선박 클릭/더블클릭 이벤트 핸들러
    var shipPickHandler = null;

    // 현재 선택된 샘플 선박 index. null이면 선택 없음
    var shipSelectedIndex = null;

    // 가까운 샘플 선박만 GLB 모델로 보여주기 위한 entity map. 전체 GLB 전환은 성능 급락
    var shipModelEntities = {};

    // 삼각형 marker 이미지를 색상별로 재사용하기 위한 캐시
    var shipMarkerImageCache = {};

    // 샘플 선박 전체 tick 카운터. trail sampling, GLB refresh 주기 등에 사용
    var shipGlobalTick = 0;

    // 샘플 선박 항적 표시 여부
    var shipTrailVisible = true;

    // 생성할 샘플 선박 대수. 변경 시 "로드된 전체 선박"은 자동 반영, 성능/항로 pool 설정은 같이 검토
    var shipPrototypeCount = 10000;

    // 항적 기록 간격 tick. 작을수록 촘촘하지만 entity 증가
    var shipTrailSampleEveryTicks = 4;

    // 항적 통계 구간 길이(초). showShipTrackStats() 구간 통계에 영향
    var shipStatsIntervalSeconds = 60;

    // 샘플 선박 히스토리 저장 간격(초). 프로토타입 확인용으로 짧게 잡음
    var shipHistorySampleSeconds = 10;

    // 샘플 선박별 히스토리 최대 점 개수. 기본값은 10초 * 60점 = 최근 약 10분 보관
    var shipHistoryMaxPoints = 60;

    // AIS 항적보기에서 백엔드에 요청할 최근 점 개수
    var aisShipTrackHistoryLimit = 60;

    // 항적보기 팝업에서 지도 위에 그린 polyline/entity 목록
    var shipTrackHistoryEntities = [];

    // 샘플 선박 위치 갱신 주기(초). 낮추면 부드럽지만 1만 대 이상에서는 CPU 부담 증가
    var shipTickSeconds = 0.25;

    // 샘플 선박 실제 위치 높이. GLB 모델과 항적 계산 기준 높이
    var shipHeightMeters = 0.8;

    // 샘플 선박 삼각형 marker를 지표면보다 띄우는 높이. 너무 낮으면 바다 마스크/지형에 잘릴 수 있음
    var shipPointHeightMeters = 26.0;

    // 선박 marker 깊이 테스트 해제 거리. 0이면 지구 반대편 marker 비침 방지를 위해 깊이 테스트 유지
    var shipMarkerDisableDepthTestDistance = 0.0;

    // 삼각형 marker 화면상 z-order 보정값. 과도한 변경은 클릭/가림 동작에 영향
    var shipMarkerEyeOffset = new Cesium.Cartesian3(0.0, 0.0, -12.0);

    // 카메라 거리별 삼각형 marker 크기 보정. 멀리서 너무 크거나 가까이서 너무 작을 때 조정
    var shipMarkerScaleByDistance = new Cesium.NearFarScalar(100000.0, 1.0, 6000000.0, 0.50);

    // 샘플 GLB 모델 크기. 삼각형 marker 크기와 별도
    var shipScale = 2.45;

    // GLB 모델 최소 픽셀 크기. 멀리 있어도 이 크기 이하로 작아지지 않음
    var shipMinimumPixelSize = 18;

    // GLB 모델 최대 scale. 너무 높이면 가까운 선박이 비현실적으로 커질 수 있음
    var shipMaximumScale = 110;

    // GLB 모델 원본 방향과 항로 heading을 맞추기 위한 보정각. 모델 파일 교체 시 재조정 가능
    var shipModelHeadingOffsetRadians = Cesium.Math.toRadians(270);

    // true면 속도 테스트 모드 기본 ON. toggleShipSpeedMode()에서 배속 전환
    var shipSpeedTestMode = true;

    // 일반 속도 배율
    var shipNormalSpeedMultiplier = 1.0;

    // 빠른 속도 테스트 배율
    var shipFastSpeedMultiplier = 4.0;

    // 선박 heading이 다음 항로 방향으로 회전하는 최대 각속도. 낮추면 천천히, 높이면 즉각 방향 전환
    var shipTurnRateDegreesPerSecond = 42.0;

    // 회전 시 GLB 모델 roll 표현 최대값. 시각 효과용, 위치 계산 영향 없음
    var shipMaxRollDegrees = 7.0;

    // roll 변화 smoothing 값. 0에 가까울수록 둔하고, 1에 가까울수록 즉각 반응
    var shipRollSmoothing = 0.16;

    // true면 후보 항로를 백엔드 route-check로 검증해 육지 통과 감소. false면 fallback/local 후보만 사용
    var shipRouteValidationEnabled = true;

    // route-check API가 항로 구간마다 확인할 샘플 수. 높이면 검출은 촘촘하지만 시작 시간 증가
    var shipRouteValidationSamples = 12;

    // 검증 통과 후 보관할 항로 pool 크기. 1만 대 분산도를 위해 기존보다 크게 잡은 값
    var shipRoutePoolSize = 900;

    // 검증할 후보 항로 최대 개수. 전 세계 그리드 후보 수와 시작 시간 사이의 균형값
    var shipRouteValidationMaxCandidates = 3000;

    // route-check API 동시 요청 수. 너무 높이면 서버 부담 증가, ships.js에서 최대 12로 제한
    var shipRouteValidationConcurrency = 8;

    // local safe lane 기반 후보를 몇 배로 jitter 생성할지 정하는 값. shipUseGlobalRandomRoutes=false일 때 주로 사용
    var shipRouteCandidateMultiplier = 4;

    // local safe lane 후보의 경도 흔들림 폭. 너무 크면 육지에 걸릴 가능성 증가
    var shipRouteJitterLon = 0.035;

    // local safe lane 후보의 위도 흔들림 폭
    var shipRouteJitterLat = 0.028;

    // true면 전 세계 해양 bbox를 그리드 셀로 나누고, route-check 통과 후보만 샘플 선박 항로로 사용
    var shipUseGlobalRandomRoutes = true;

    // 전역 랜덤 항로의 최소 waypoint 수. 적으면 단순하고, 많으면 자연스럽지만 검증 비용 증가
    var shipRandomRouteMinWaypoints = 4;

    // 전역 랜덤 항로의 최대 waypoint 수. 높이면 항로가 복잡해지지만 검증 비용도 증가
    var shipRandomRouteMaxWaypoints = 6;

    // 전 세계 해양 후보 그리드 경도 간격(도). 작게 잡을수록 분산은 촘촘하지만 후보/검증량 증가
    var shipGlobalGridLonStepDegrees = 10.0;

    // 전 세계 해양 후보 그리드 위도 간격(도). 극지/적도 모두 같은 격자로 나누는 MVP 기준값
    var shipGlobalGridLatStepDegrees = 7.0;

    // 후보 route waypoint가 셀 경계에 너무 붙지 않도록 안쪽으로 밀어 넣는 여백(도)
    var shipGlobalGridCellMarginDegrees = 0.35;

    // 전역 랜덤 워크 항로에서 waypoint 사이 최대 이동폭(도). 너무 크면 육지/해협을 가로지를 확률 증가
    var shipGlobalRouteMaxHopDegrees = 2.4;

    // 기본 샘플 선박 삼각형 marker 크기. 1만 대 기준으로 너무 키우면 화면 혼잡
    var shipPointPixelSize = 4.4;

    // 선택된 샘플 선박 marker 크기
    var shipPointSelectedPixelSize = 7.4;

    // 관심 선박 marker 크기. shipInterestIndexes에 포함된 선박에 적용
    var shipPointInterestPixelSize = 5.8;

    // 샘플 선박 중 GLB 모델로 바꿔 보여줄 최대 개수. 대량 선박 성능 보호용
    var shipGlbMaxCount = 12;

    // 카메라와 이 거리(m) 안에 들어온 샘플 선박만 GLB 전환 후보
    var shipGlbNearDistanceMeters = 90000;

    // 샘플 GLB 전환 상태 재계산 주기 tick
    var shipGlbRefreshEveryTicks = 8;

    // 선박 한 대당 보관할 항적 최대 점 개수. 대량 선박에서 높이면 메모리/entity 증가
    var shipTrailMaxPoints = 150;

    // 항적 선 굵기
    var shipTrailSegmentWidth = 4.0;

    // 선택된 샘플 선박은 뒤쪽 항적 대신 heading 앞쪽 방향선을 보여줌. 선박 진행 방향 확인용
    var selectedShipHeadingLineMeters = 6500.0;

    // 관심 선박 index map. 예: { "0": true, "25": true } 추가 시 해당 선박 강조
    var shipInterestIndexes = { "0": true };

    // AIS 선박 표시 활성 여부. 샘플 선박과 별도이며 현재 UI에서는 둘 중 하나를 켜는 방식
    var aisShipEnabled = false;

    // AIS latest API polling setInterval 핸들
    var aisShipTimer = null;

    // AIS 선박 삼각형 marker BillboardCollection
    var aisShipPointCollection = null;

    // AIS 선박을 vesselId/MMSI 기준으로 보관하는 map. 팝업과 marker 업데이트가 이 데이터 사용
    var aisShipById = {};

    // AIS 선박 클릭/더블클릭 이벤트 핸들러
    var aisShipPickHandler = null;

    // 카메라 이동 종료 시 AIS GLB 전환을 갱신하는 hook 설치 여부
    var aisShipCameraRefreshHookInstalled = false;

    // 현재 선택된 AIS 선박 id
    var selectedAisShipId = null;

    // AIS 선박 GLB 모델 entity map
    var aisShipModelEntities = {};

    // AIS latest API polling 주기(초). 낮추면 실시간성은 좋아지지만 서버/API 부담 증가
    var aisShipPollSeconds = 3;

    // 한 번에 받아올 AIS 선박 최대 개수. 백엔드 API가 limit을 지원해야 의미 있음
    var aisShipLimit = 5000;

    // AIS GLB 모델 위치 높이
    var aisShipHeightMeters = 1.2;

    // AIS 삼각형 marker를 지표면보다 띄우는 높이
    var aisShipPointHeightMeters = 26.0;

    // true면 현재 화면 bbox 기준 AIS 조회를 의도한 옵션. 현재 운영 구조에서는 false가 안정적
    var aisShipUseViewBbox = false;

    // AIS 선박 중 GLB 모델로 보여줄 최대 개수. 샘플 선박과 마찬가지로 성능 보호용
    var aisShipModelMaxCount = 180;

    // 카메라와 이 거리(m) 안에 들어온 AIS 선박만 GLB 전환 후보
    var aisShipGlbNearDistanceMeters = 180000;

    // AIS GLB 모델 크기
    var aisShipModelScale = 1.25;

    // AIS GLB 모델 최소 픽셀 크기
    var aisShipModelMinimumPixelSize = 16;

    // AIS GLB 모델 최대 scale
    var aisShipModelMaximumScale = 85;

    // AIS GLB 모델 방향 보정각. 기본값은 샘플 선박 모델 보정각과 동일
    var aisShipModelHeadingOffsetRadians = shipModelHeadingOffsetRadians;

    // 샘플 선박 기본 marker 색
    var shipPointColor = Cesium.Color.fromCssColorString("#3db8ff");

    // 가까운 샘플 선박 marker 색
    var shipPointNearColor = Cesium.Color.fromCssColorString("#7ee7ff");

    // 선택된 선박 marker 색
    var shipPointSelectedColor = Cesium.Color.fromCssColorString("#ffd166");

    // 관심 선박 marker 색
    var shipPointInterestColor = Cesium.Color.fromCssColorString("#73ffb8");

    // AIS 선박 기본 marker 색
    var aisShipPointColor = Cesium.Color.fromCssColorString("#ffb703");

    // 오래 갱신되지 않은 AIS 선박 marker 색
    var aisShipStalePointColor = Cesium.Color.fromCssColorString("#8d99ae");

    // 샘플 선박 항적 색상 팔레트. 선박 index 기준 순환 적용
    var shipTrailPalette = [
        Cesium.Color.fromCssColorString("#39d4ff"),
        Cesium.Color.fromCssColorString("#73ffb8"),
        Cesium.Color.fromCssColorString("#ffd166"),
        Cesium.Color.fromCssColorString("#ff8fab")
    ];

    // local safe lane 모드의 부산/일본 인근 후보 항로 허용 bbox. shipUseGlobalRandomRoutes=false 또는 fallback 필터에서 사용
    var shipPrototypeSeaBounds = { west: 128.40, south: 33.85, east: 130.25, north: 35.75 };

    // 전역 선박 항로 후보를 만들 대양권 bbox 목록. 각 bbox를 그리드 셀로 쪼갠 뒤 route-check 검증
    var shipGlobalSpawnRegions = [
        { name: "north_pacific_west", west: 142.0, south: 12.0, east: 178.0, north: 48.0 },
        { name: "north_pacific_east", west: -170.0, south: 12.0, east: -125.0, north: 50.0 },
        { name: "south_pacific_west", west: 150.0, south: -48.0, east: 178.0, north: -8.0 },
        { name: "south_pacific_east", west: -165.0, south: -50.0, east: -85.0, north: -8.0 },
        { name: "indian_ocean", west: 48.0, south: -35.0, east: 100.0, north: 10.0 },
        { name: "south_indian", west: 20.0, south: -50.0, east: 115.0, north: -22.0 },
        { name: "north_atlantic_west", west: -72.0, south: 22.0, east: -35.0, north: 55.0 },
        { name: "north_atlantic_east", west: -35.0, south: 20.0, east: -10.0, north: 58.0 },
        { name: "south_atlantic", west: -55.0, south: -45.0, east: 5.0, north: -5.0 },
        { name: "east_asia_offshore", west: 122.0, south: 24.0, east: 154.0, north: 43.0 },
        { name: "barents_kara", west: 15.0, south: 68.0, east: 60.0, north: 78.0 },
        { name: "southern_ocean", west: -60.0, south: -62.0, east: 60.0, north: -52.0 }
    ];

    // 검증 실패, API 비활성, 또는 local mode에서 사용할 안전 항로 목록. 좌표 추가 시 육지 통과 여부 직접 확인
    var shipSafeLanes = [
        [
            { lon: 129.1700, lat: 35.0200 },
            { lon: 129.2600, lat: 35.0400 },
            { lon: 129.3900, lat: 35.0000 },
            { lon: 129.4250, lat: 34.9300 },
            { lon: 129.3000, lat: 34.8950 },
            { lon: 129.1850, lat: 34.9450 }
        ],
        [
            { lon: 129.4700, lat: 35.4300 },
            { lon: 129.6350, lat: 35.5450 },
            { lon: 129.9000, lat: 35.4650 },
            { lon: 130.0200, lat: 35.2750 },
            { lon: 129.7600, lat: 35.1600 },
            { lon: 129.5200, lat: 35.2400 }
        ],
        [
            { lon: 128.7200, lat: 34.6200 },
            { lon: 128.9750, lat: 34.7350 },
            { lon: 129.2500, lat: 34.6900 },
            { lon: 129.4200, lat: 34.5150 },
            { lon: 129.1800, lat: 34.3650 },
            { lon: 128.8600, lat: 34.4150 }
        ],
        [
            { lon: 129.2100, lat: 34.1950 },
            { lon: 129.5000, lat: 34.3000 },
            { lon: 129.8250, lat: 34.2450 },
            { lon: 129.9300, lat: 34.0200 },
            { lon: 129.6000, lat: 33.9250 },
            { lon: 129.2700, lat: 33.9900 }
        ],
        [
            { lon: 128.6000, lat: 34.9700 },
            { lon: 128.8200, lat: 35.0600 },
            { lon: 129.0200, lat: 35.0150 },
            { lon: 129.0900, lat: 34.8550 },
            { lon: 128.8850, lat: 34.7350 },
            { lon: 128.6400, lat: 34.8000 }
        ],
        [
            { lon: 129.1450, lat: 34.9550 },
            { lon: 129.2400, lat: 34.9850 },
            { lon: 129.3350, lat: 35.0400 },
            { lon: 129.4200, lat: 35.0250 },
            { lon: 129.3650, lat: 34.9300 },
            { lon: 129.2350, lat: 34.9050 }
        ],
        [
            { lon: 128.5200, lat: 34.2450 },
            { lon: 128.8450, lat: 34.3100 },
            { lon: 129.0850, lat: 34.2050 },
            { lon: 129.0100, lat: 34.0200 },
            { lon: 128.6900, lat: 33.9700 },
            { lon: 128.4550, lat: 34.0750 }
        ],
        [
            { lon: 129.7400, lat: 34.8100 },
            { lon: 129.9750, lat: 34.9300 },
            { lon: 130.1800, lat: 34.8250 },
            { lon: 130.1250, lat: 34.6200 },
            { lon: 129.8500, lat: 34.5400 },
            { lon: 129.6650, lat: 34.6500 }
        ]
    ];
    /**************************************************************************
     * Ship prototype and AIS vessel state END
     **************************************************************************/

    /**************************************************************************
     * Shared global state and backend URL settings END
     **************************************************************************/
