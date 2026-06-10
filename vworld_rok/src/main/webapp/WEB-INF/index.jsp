<%@ page language="java" contentType="text/html; charset=UTF-8" pageEncoding="UTF-8"%>
<%
    String vworldKey = "77051880-0905-3E27-8551-74F83A9486BF";
    String host = request.getHeader("Host");
    if (host == null || host.isEmpty()) {
        host = request.getServerName() + ":" + request.getServerPort();
    }
    String vworldDomain = host;
%>
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Arctic Sea Route Monitor</title>
    <script type="text/javascript"
        src="https://map.vworld.kr/js/webglMapInit.js.do?version=3.0&apiKey=<%= vworldKey %>&domain=<%= vworldDomain %>">
    </script>
    <link rel="stylesheet" href="<%= request.getContextPath() %>/css/vworld/maritime-control.css">
    <!-- ICE-CONCEPT START -->
    <link rel="stylesheet" href="<%= request.getContextPath() %>/css/vworld/ice-concept.css">
    <!-- ICE-CONCEPT END -->
</head>
<body>
<div id="wrap">
    <div id="toolbar">
        <div class="toolbar-brand">
            <span class="brand-kicker">MARITIME OPS</span>
            <strong>Arctic Sea Route Monitor</strong>
            <span class="toolbar-subtitle">VWorld / Cesium maritime control center</span>
        </div>
        <div class="toolbar-nav">
            <button id="panelRouteButton" type="button" onclick="openControlPanel('route')">항로관리</button>
            <button id="panelZoneButton" type="button" onclick="openControlPanel('zone')">구역관리</button>
            <button id="panelTrackButton" type="button" onclick="openControlPanel('track')">항적관리</button>
            <button id="panelAreaButton" type="button" onclick="openControlPanel('area')">권역관리</button>
            <button id="panelStatsButton" type="button" onclick="openControlPanel('stats')">통계관리</button>
            <button id="panelBackgroundButton" type="button" onclick="openControlPanel('background')">배경관리</button>
        </div>
        <button type="button" onclick="applyGlobalOceanMask()">전역 해양 마스크 ON</button>
        <button type="button" onclick="removeGlobalOceanMask()">전역 해양 마스크 OFF</button>
        <button type="button" onclick="checkGlobalOceanMaskDebug()">마스크 상태 확인</button>
        <button type="button" onclick="moveToGlobalOceanMaskBounds()">데이터 영역으로 이동</button>
        <button id="arcticNsrOnButton" type="button" onclick="applyArcticNsrOn()">북동항로 ON</button>
        <button type="button" onclick="removeArcticNsr()">북동항로 OFF</button>
        <button id="arcticNwpOnButton" type="button" onclick="applyArcticNwpOn()">북서항로 ON</button>
        <button type="button" onclick="removeArcticNwp()">북서항로 OFF</button>
        <button id="arcticTsrOnButton" type="button" onclick="applyArcticTsrOn()">TSR ON</button>
        <button type="button" onclick="removeArcticTsr()">TSR OFF</button>
        <button id="arcticAbrOnButton" type="button" onclick="applyArcticAbrOn()">ABR ON</button>
        <button type="button" onclick="removeArcticAbr()">ABR OFF</button>
        <div id="arcticCorridorControls" class="route-corridor-controls">
            <span id="arcticCorridorSettingsNsr" class="route-settings-card">
                <span class="route-settings-head">
                    <strong>북동항로</strong>
                    <small>NEP / NSR</small>
                </span>
                <span class="route-settings-fields">
                    <label>L <input id="arcticCorridorNsrLeftNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="북동항로 왼쪽 폭(해리)"></label>
                    <label>R <input id="arcticCorridorNsrRightNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="북동항로 오른쪽 폭(해리)"></label>
                    <label>색 <input id="arcticCorridorNsrColor" type="color" value="#ff2d2d" oninput="redrawArcticRouteSettingsFromInputs()" title="북동항로 색상"></label>
                    <label>투명 <input id="arcticCorridorNsrAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawArcticRouteSettingsFromInputs()" title="북동항로 투명도"></label>
                </span>
            </span>
            <span id="arcticCorridorSettingsNwp" class="route-settings-card">
                <span class="route-settings-head">
                    <strong>북서항로</strong>
                    <small>NWP</small>
                </span>
                <span class="route-settings-fields">
                    <label>L <input id="arcticCorridorNwpLeftNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="북서항로 왼쪽 폭(해리)"></label>
                    <label>R <input id="arcticCorridorNwpRightNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="북서항로 오른쪽 폭(해리)"></label>
                    <label>색 <input id="arcticCorridorNwpColor" type="color" value="#3498db" oninput="redrawArcticRouteSettingsFromInputs()" title="북서항로 색상"></label>
                    <label>투명 <input id="arcticCorridorNwpAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawArcticRouteSettingsFromInputs()" title="북서항로 투명도"></label>
                </span>
            </span>
            <span id="arcticCorridorSettingsTsr" class="route-settings-card">
                <span class="route-settings-head">
                    <strong>TSR</strong>
                    <small>Transpolar</small>
                </span>
                <span class="route-settings-fields">
                    <label>L <input id="arcticCorridorTsrLeftNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="TSR 왼쪽 폭(해리)"></label>
                    <label>R <input id="arcticCorridorTsrRightNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="TSR 오른쪽 폭(해리)"></label>
                    <label>색 <input id="arcticCorridorTsrColor" type="color" value="#9b59b6" oninput="redrawArcticRouteSettingsFromInputs()" title="TSR 색상"></label>
                    <label>투명 <input id="arcticCorridorTsrAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawArcticRouteSettingsFromInputs()" title="TSR 투명도"></label>
                </span>
            </span>
            <span id="arcticCorridorSettingsAbr" class="route-settings-card">
                <span class="route-settings-head">
                    <strong>ABR</strong>
                    <small>Arctic Bridge</small>
                </span>
                <span class="route-settings-fields">
                    <label>L <input id="arcticCorridorAbrLeftNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="ABR 왼쪽 폭(해리)"></label>
                    <label>R <input id="arcticCorridorAbrRightNm" type="number" min="0" step="1" value="30" oninput="redrawArcticRouteSettingsFromInputs()" title="ABR 오른쪽 폭(해리)"></label>
                    <label>색 <input id="arcticCorridorAbrColor" type="color" value="#2ecc71" oninput="redrawArcticRouteSettingsFromInputs()" title="ABR 색상"></label>
                    <label>투명 <input id="arcticCorridorAbrAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawArcticRouteSettingsFromInputs()" title="ABR 투명도"></label>
                </span>
            </span>
        </div>
        <button type="button" onclick="moveToArcticNsr()">북동항로로 이동</button>
        <button type="button" onclick="moveToArcticNwp()">북서항로로 이동</button>
        <!-- 육지까지 가리는 대한민국 중심 원 반경 기능 주석 START
        <button id="koreaNmCircleOnButton" type="button" onclick="applyKoreaNmCircle()">대한민국 1000NM ON</button>
        <button type="button" onclick="removeKoreaNmCircle()">대한민국 1000NM OFF</button>
        -->
        <button type="button" onclick="moveToArcticTsr()">TSR 이동</button>
        <button type="button" onclick="moveToArcticAbr()">ABR 이동</button>
        <!-- 육지까지 가리는 대한민국 중심 원 반경 기능 주석
        <span id="koreaNmCircleControls" class="nm-circle-controls">
            <strong>반경원</strong>
            반경 <input id="koreaNmCircleRadiusNm" type="number" min="1" step="10" value="1000" oninput="redrawKoreaNmCircleFromInputs()" title="중심 좌표 기준 반경(해리)">
            NM
            색 <input id="koreaNmCircleColor" type="color" value="#22e6a8" oninput="redrawKoreaNmCircleFromInputs()" title="원 색상">
            투명 <input id="koreaNmCircleAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.25" oninput="redrawKoreaNmCircleFromInputs()" title="원 투명도">
        </span>
        <button type="button" onclick="moveToKoreaNmCircle()">1000NM 원으로 이동</button>
        육지까지 가리는 대한민국 중심 원 반경 기능 주석 END -->
        <button type="button" onclick="startShipPrototype()">선박 프로토타입 ON</button>
        <button type="button" onclick="stopShipPrototype()">선박 OFF</button>
        <button type="button" onclick="toggleShipSpeedMode()">선박 속도 x1/x6</button>
        <button type="button" onclick="toggleShipTrail()">항적 ON/OFF</button>
        <button type="button" onclick="showShipTrackStats()">항적 통계</button>
        <button type="button" onclick="moveToShip()">선박으로 이동</button>
        <button type="button" onclick="startAisShips()">AIS 선박 ON</button>
        <button type="button" onclick="stopAisShips()">AIS 선박 OFF</button>
        <button type="button" onclick="checkAisShipStatus()">AIS 상태 확인</button>
        <button type="button" onclick="moveToAisShips()">AIS ships 이동</button>
        <span id="hint">
            <code>/api/global-ocean-tiles/...</code> 는 Spring URL입니다.
            현재 <code>chunks</code> 모드에서는 manifest에 기록된 청크 중, 타일 범위와 겹치는 파일만 서버가 읽어서 PNG 타일을 만듭니다.
            상태 확인: <code>/api/global-ocean-tiles/sea_mask/debug</code>
        </span>
    </div>
    <aside id="controlDrawer" class="control-drawer" aria-hidden="true">
        <div class="drawer-header">
            <div>
                <span class="drawer-eyebrow">CONTROL PANEL</span>
                <strong id="controlPanelTitle">항로관리</strong>
            </div>
            <button class="drawer-close" type="button" onclick="closeControlPanel()" aria-label="패널 닫기">×</button>
        </div>
        <div class="drawer-body">
            <section id="routeControlPanel" class="drawer-panel">
                <!-- POHANG TSS LAYER UI START -->
                <div class="control-section">
                    <h3>Yeongilman TSS</h3>
                    <p class="control-note">S-57 extracted traffic separation GeoJSON around Yeongilman/Pohang. Lane polygons, two-way route parts, boundaries, separation lines, and ORIENT arrows are rendered as a visual guide layer.</p>
                    <div class="button-grid toggle-grid">
                        <button id="pohangTssOnButton" type="button" onclick="applyPohangTssLayer()">Yeongil TSS ON</button>
                        <button id="pohangTssOffButton" class="toggle-off" type="button" onclick="removePohangTssLayer()">Yeongil TSS OFF</button>
                        <button id="pohangTssMoveButton" class="action-button" type="button" onclick="moveToPohangTss()">Move to TSS</button>
                        <button id="pohangTssDebugButton" class="action-button" type="button" onclick="checkPohangTssDebug()">TSS status</button>
                    </div>
                    <p class="control-note endpoint-note"><code>/api/pohang/tss/...</code></p>
                </div>
                <!-- POHANG TSS LAYER UI END -->
                <!-- YEONGIL EXIT TSS UI START -->
                <div class="control-section">
                    <h3>영일만 퇴항 TSS</h3>
                    <p class="control-note">연일만항 북쪽 임시 통항분리선(전쟁 시나리오). 항만에서 안전구역 방향으로 나가는 outbound / 반대 inbound 차선. 중심 (129.4393, 36.12446).</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilExitTssOnButton" type="button" onclick="applyYeongilExitTssLayer()">퇴항 TSS ON</button>
                        <button id="yeongilExitTssOffButton" class="toggle-off" type="button" onclick="removeYeongilExitTssLayer()">퇴항 TSS OFF</button>
                        <button id="yeongilExitTssMoveButton" class="action-button" type="button" onclick="moveToYeongilExitTss()">퇴항 TSS로 이동</button>
                    </div>
                </div>
                <!-- YEONGIL EXIT TSS UI END -->
                <!-- YEONGIL HARBOR ENTRANCE TO EXIT TSS ROUTE UI START -->
                <div class="control-section">
                    <h3>항만 입구 → 퇴항 TSS 경로</h3>
                    <p class="control-note">하역 완료 선박이 영일만항 입구에서 퇴항 통항분리(TSS)까지 이동하는 가이드 경로입니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilHarborExitRouteOnButton" type="button" onclick="applyYeongilHarborExitRoute()">항만→TSS 경로 ON</button>
                        <button id="yeongilHarborExitRouteOffButton" class="toggle-off" type="button" onclick="removeYeongilHarborExitRoute()">항만→TSS 경로 OFF</button>
                        <button id="yeongilHarborExitRouteMoveButton" class="action-button" type="button" onclick="moveToYeongilHarborExitRoute()">항만→TSS 경로로 이동</button>
                    </div>
                    <div class="route-corridor-controls">
                        <span class="route-settings-card">
                            <strong>항만→TSS 경로 폭</strong>
                            <span class="route-settings-inputs">
                                <label>L <input id="yeongilHarborExitCorridorLeftNm" type="number" min="0" step="0.05" value="0.08" oninput="redrawYeongilHarborExitRouteSettingsFromInputs()" title="왼쪽 폭(해리)"></label>
                                <label>R <input id="yeongilHarborExitCorridorRightNm" type="number" min="0" step="0.05" value="0.08" oninput="redrawYeongilHarborExitRouteSettingsFromInputs()" title="오른쪽 폭(해리)"></label>
                                <label>색 <input id="yeongilHarborExitCorridorColor" type="color" value="#f0c33c" oninput="redrawYeongilHarborExitRouteSettingsFromInputs()" title="경로 색상"></label>
                                <label>투명 <input id="yeongilHarborExitCorridorAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawYeongilHarborExitRouteSettingsFromInputs()" title="경로 투명도"></label>
                            </span>
                        </span>
                    </div>
                </div>
                <!-- YEONGIL HARBOR ENTRANCE TO EXIT TSS ROUTE UI END -->
                <!-- YEONGIL EXIT TSS TO SAFE ZONE ROUTE UI START -->
                <div class="control-section">
                    <h3>퇴항 TSS → 안전구역 경로</h3>
                    <p class="control-note">퇴항 통항분리(TSS)에서 안전구역 방향으로 이어지는 가이드 경로입니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilExitSafeRouteOnButton" type="button" onclick="applyYeongilExitSafeRoute()">TSS→안전구역 경로 ON</button>
                        <button id="yeongilExitSafeRouteOffButton" class="toggle-off" type="button" onclick="removeYeongilExitSafeRoute()">TSS→안전구역 경로 OFF</button>
                        <button id="yeongilExitSafeRouteMoveButton" class="action-button" type="button" onclick="moveToYeongilExitSafeRoute()">TSS→안전구역 경로로 이동</button>
                    </div>
                    <div class="route-corridor-controls">
                        <span class="route-settings-card">
                            <strong>TSS→안전구역 경로 폭</strong>
                            <span class="route-settings-inputs">
                                <label>L <input id="yeongilExitSafeCorridorLeftNm" type="number" min="0" step="0.05" value="0.08" oninput="redrawYeongilExitSafeRouteSettingsFromInputs()" title="왼쪽 폭(해리)"></label>
                                <label>R <input id="yeongilExitSafeCorridorRightNm" type="number" min="0" step="0.05" value="0.08" oninput="redrawYeongilExitSafeRouteSettingsFromInputs()" title="오른쪽 폭(해리)"></label>
                                <label>색 <input id="yeongilExitSafeCorridorColor" type="color" value="#39d98a" oninput="redrawYeongilExitSafeRouteSettingsFromInputs()" title="경로 색상"></label>
                                <label>투명 <input id="yeongilExitSafeCorridorAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawYeongilExitSafeRouteSettingsFromInputs()" title="경로 투명도"></label>
                            </span>
                        </span>
                    </div>
                </div>
                <!-- YEONGIL EXIT TSS TO SAFE ZONE ROUTE UI END -->
                <!-- YEONGIL ENTRY ROUTE UI START -->
                <div class="control-section">
                    <h3>영일만 진입 항로</h3>
                    <p class="control-note">다두포 해수욕장 해상 진입점에서 호미곶 북쪽 바다를 거쳐 영일만 통항분리(TSS) 합류구역까지 이어지는 가이드 항로입니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilEntryRouteOnButton" type="button" onclick="applyYeongilEntryRoute()">진입 항로 ON</button>
                        <button id="yeongilEntryRouteOffButton" class="toggle-off" type="button" onclick="removeYeongilEntryRoute()">진입 항로 OFF</button>
                        <button id="yeongilEntryRouteMoveButton" class="action-button" type="button" onclick="moveToYeongilEntryRoute()">진입 항로로 이동</button>
                    </div>
                    <div class="route-corridor-controls">
                        <span class="route-settings-card">
                            <strong>진입 항로 폭</strong>
                            <span class="route-settings-inputs">
                                <label>L <input id="yeongilEntryCorridorLeftNm" type="number" min="0" step="0.1" value="0.15" oninput="redrawYeongilEntryRouteSettingsFromInputs()" title="왼쪽 폭(해리)"></label>
                                <label>R <input id="yeongilEntryCorridorRightNm" type="number" min="0" step="0.1" value="0.15" oninput="redrawYeongilEntryRouteSettingsFromInputs()" title="오른쪽 폭(해리)"></label>
                                <label>색 <input id="yeongilEntryCorridorColor" type="color" value="#ff9f1a" oninput="redrawYeongilEntryRouteSettingsFromInputs()" title="항로 색상"></label>
                                <label>투명 <input id="yeongilEntryCorridorAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.32" oninput="redrawYeongilEntryRouteSettingsFromInputs()" title="항로 투명도"></label>
                            </span>
                        </span>
                    </div>
                </div>
                <!-- YEONGIL ENTRY ROUTE UI END -->
                <div class="control-section">
                    <h3>북극항로 표시</h3>
                    <p class="control-note">각 항로의 기준선과 좌우 폭을 켜고 끕니다. 폭, 색상, 투명도는 항로별 카드에서 따로 조절합니다.</p>
                    <label class="bulk-toggle" for="arcticAllToggle">
                        <span>
                            북극항로 전체 선택
                            <small>전체 ON/OFF를 한 번에 전환합니다.</small>
                        </span>
                        <input id="arcticAllToggle" type="checkbox" onchange="toggleAllArcticRoutesFromCheckbox(this.checked)">
                    </label>
                    <div class="button-grid toggle-grid">
                        <span id="slotArcticNsrOn" class="control-slot"></span>
                        <button id="arcticNsrOffButton" class="toggle-off" type="button" onclick="removeArcticNsr()">북동항로 OFF</button>
                        <span id="slotArcticNwpOn" class="control-slot"></span>
                        <button id="arcticNwpOffButton" class="toggle-off" type="button" onclick="removeArcticNwp()">북서항로 OFF</button>
                        <span id="slotArcticTsrOn" class="control-slot"></span>
                        <button id="arcticTsrOffButton" class="toggle-off" type="button" onclick="removeArcticTsr()">TSR OFF</button>
                        <span id="slotArcticAbrOn" class="control-slot"></span>
                        <button id="arcticAbrOffButton" class="toggle-off" type="button" onclick="removeArcticAbr()">ABR OFF</button>
                    </div>
                    <div id="slotArcticCorridorControls"></div>
                </div>
                <div class="control-section">
                    <h3>항로 이동</h3>
                    <div class="button-grid">
                        <button id="moveArcticNsrButton" class="action-button" type="button" onclick="moveToArcticNsr()">북동항로로 이동</button>
                        <button id="moveArcticNwpButton" class="action-button" type="button" onclick="moveToArcticNwp()">북서항로로 이동</button>
                        <button id="moveArcticTsrButton" class="action-button" type="button" onclick="moveToArcticTsr()">TSR 이동</button>
                        <button id="moveArcticAbrButton" class="action-button" type="button" onclick="moveToArcticAbr()">ABR 이동</button>
                    </div>
                </div>
            </section>

            <section id="zoneControlPanel" class="drawer-panel">
                <!-- YEONGIL SHIP WAITING ZONE UI START -->
                <div class="control-section">
                    <h3>선박 대기구역</h3>
                    <p class="control-note">다두포 진입 항로와 통항분리(TSS) 사이의 원형 대기 공간입니다. 진입 항로에서 제거한 좌표(129.482334, 36.078503) 중심에 배치됩니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilWaitingZoneOnButton" type="button" onclick="applyYeongilWaitingZone()">대기구역 ON</button>
                        <button id="yeongilWaitingZoneOffButton" class="toggle-off" type="button" onclick="removeYeongilWaitingZone()">대기구역 OFF</button>
                        <button id="yeongilWaitingZoneMoveButton" class="action-button" type="button" onclick="moveToYeongilWaitingZone()">대기구역으로 이동</button>
                    </div>
                    <span id="yeongilWaitingZoneControls" class="ship-zone-controls active">
                        <strong>대기구역 표시</strong>
                        <label>반경(NM) <input id="yeongilWaitingZoneRadiusNm" class="alpha-input" type="number" min="0.1" max="2" step="0.05" value="0.75" oninput="redrawYeongilWaitingZoneFromInputs()" title="대기구역 반경(해리)"></label>
                        <label>색 <input id="yeongilWaitingZoneColor" type="color" value="#00c8ff" oninput="redrawYeongilWaitingZoneFromInputs()" title="대기구역 색상"></label>
                        <label>투명 <input id="yeongilWaitingZoneAlpha" class="alpha-input" type="number" min="0.08" max="0.75" step="0.05" value="0.34" oninput="redrawYeongilWaitingZoneFromInputs()" title="대기구역 투명도"></label>
                    </span>
                </div>
                <!-- YEONGIL SHIP WAITING ZONE UI END -->
                <!-- YEONGIL SAFE ZONE UI START -->
                <div class="control-section">
                    <h3>안전 구역</h3>
                    <p class="control-note">영일만항 밖 원형 안전구역 가이드입니다. 중심 좌표(129.479655, 36.136822)에 고정 배치됩니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilSafeZoneOnButton" type="button" onclick="applyYeongilSafeZone()">안전구역 ON</button>
                        <button id="yeongilSafeZoneOffButton" class="toggle-off" type="button" onclick="removeYeongilSafeZone()">안전구역 OFF</button>
                        <button id="yeongilSafeZoneMoveButton" class="action-button" type="button" onclick="moveToYeongilSafeZone()">안전구역으로 이동</button>
                    </div>
                    <span id="yeongilSafeZoneControls" class="ship-zone-controls active">
                        <strong>안전구역 표시</strong>
                        <label>반경(NM) <input id="yeongilSafeZoneRadiusNm" class="alpha-input" type="number" min="0.1" max="2" step="0.05" value="0.75" oninput="redrawYeongilSafeZoneFromInputs()" title="안전구역 반경(해리)"></label>
                        <label>색 <input id="yeongilSafeZoneColor" type="color" value="#b86bff" oninput="redrawYeongilSafeZoneFromInputs()" title="안전구역 색상"></label>
                        <label>투명 <input id="yeongilSafeZoneAlpha" class="alpha-input" type="number" min="0.08" max="0.75" step="0.05" value="0.34" oninput="redrawYeongilSafeZoneFromInputs()" title="안전구역 투명도"></label>
                    </span>
                </div>
                <!-- YEONGIL SAFE ZONE UI END -->
            </section>

            <section id="areaControlPanel" class="drawer-panel">
                <!-- YEONGIL BERTH ZONE UI START -->
                <div class="control-section">
                    <h3>&#50689;&#51068;&#47564;&#54637; &#51217;&#50504; &#44396;&#50669;</h3>
                    <p class="control-note">Yeongilman Port scenario berth/loading polygons. The four colored zones are visual guides for cargo and vessel class separation.</p>
                    <div class="button-grid toggle-grid">
                        <button id="yeongilBerthZonesOnButton" type="button" onclick="applyYeongilBerthZones()">Berth Zones ON</button>
                        <button id="yeongilBerthZonesOffButton" class="toggle-off" type="button" onclick="removeYeongilBerthZones()">Berth Zones OFF</button>
                        <button id="yeongilBerthZonesMoveButton" class="action-button" type="button" onclick="moveToYeongilBerthZones()">Move to Berths</button>
                    </div>
                    <span id="yeongilBerthZoneControls" class="ship-zone-controls active">
                        <strong>&#51228;1~4&#44396;&#50669;</strong>
                        Alpha <input id="yeongilBerthZoneAlpha" class="alpha-input" type="number" min="0.08" max="0.75" step="0.05" value="0.38" oninput="redrawYeongilBerthZonesFromInputs()" title="Berth zone transparency">
                    </span>
                </div>
                <!-- YEONGIL BERTH ZONE UI END -->
                <div class="control-section">
                   <!--  <h3>대한민국 반경</h3>
                    <p class="control-note">대한민국 기준 반경 원을 별도 레이어로 표시합니다. 아래 통계는 현재 프론트가 보유한 샘플/AIS 선박 전체를 기준으로 계산합니다.</p>
                    <div class="button-grid toggle-grid">
                        <span id="slotKoreaNmCircleOn" class="control-slot"></span>
                        <button id="koreaNmCircleOffButton" class="toggle-off" type="button" onclick="removeKoreaNmCircle()">대한민국 1000NM OFF</button>
                    </div>
                    <div id="slotKoreaNmCircleControls"></div>
                    <div class="button-row action-row">
                        <button id="moveKoreaNmCircleButton" class="action-button" type="button" onclick="moveToKoreaNmCircle()">1000NM 원으로 이동</button>
                    </div> -->
                        <h3>대한민국 반경</h3>
					                        <p class="control-note">기존 전역 바다 가림막과 대한민국 반경 원을 교차시켜, 육지는 제외하고 바다 위에만 별도 반경 레이어를 표시합니다.</p>
					                        <div class="button-grid toggle-grid">
					                            <button id="koreaOceanRadiusOnButton" type="button" onclick="applyKoreaOceanRadiusMask()">대한민국1000NM ON</button>
					                            <button id="koreaOceanRadiusOffButton" class="toggle-off" type="button" onclick="removeKoreaOceanRadiusMask()">대한민국1000NM OFF</button>
					                        </div>
					                        <span id="koreaOceanRadiusControls" class="nm-circle-controls active">
					                            <strong>바다반경</strong>
					                            반경 <input id="koreaOceanRadiusNm" type="number" min="1" step="10" value="1000" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="중심 좌표 기준 바다 반경(해리)">
					                            NM
					                            색 <input id="koreaOceanRadiusColor" type="color" value="#22e6a8" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="바다만 반경 색상">
					                            투명 <input id="koreaOceanRadiusAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.25" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="바다만 반경 투명도">
					                        </span>
                      <div class="button-row action-row">
                          <button id="moveKoreaOceanRadiusButton" class="action-button" type="button" onclick="moveToKoreaOceanRadiusMask()">1000NM으로 이동</button>
   					  </div>
                </div>
                <div class="control-section">
                    <h3>원 안 선박 표시</h3>
                    <p class="control-note">화면 위치와 줌 상태와 무관하게, 현재 로드된 샘플 선박과 AIS 선박 중 대한민국 반경 원 안에 들어온 선박을 집계하고 강조합니다.</p>
                    <div class="zone-summary-grid">
                        <div class="zone-stat-card primary">
                            <span>원 안 전체 선박</span>
                            <strong id="koreaNmInsideVisibleShipCount">0</strong>
                        </div>
                        <div class="zone-stat-card">
                            <span>로드된 전체 선박</span>
                            <strong id="koreaNmVisibleShipCount">0</strong>
                        </div>
                        <div class="zone-stat-card">
                            <span>샘플 원 안</span>
                            <strong id="koreaNmInsideSampleShipCount">0</strong>
                        </div>
                        <div class="zone-stat-card">
                            <span>AIS 원 안</span>
                            <strong id="koreaNmInsideAisShipCount">0</strong>
                        </div>
                    </div>
                    <span id="koreaNmCircleShipControls" class="ship-zone-controls active">
                        <strong>선박 강조</strong>
                        색 <input id="koreaNmCircleShipInsideColor" type="color" value="#ffcc00" oninput="refreshKoreaNmCircleShipHighlights()" title="대한민국 반경 원 안 선박 강조색">
                    </span>
                    <!-- <div class="sea-radius-panel">
                        <h4>대한민국 반경(바다만)</h4>
                        <p class="control-note">기존 전역 바다 가림막과 대한민국 반경 원을 교차시켜, 육지는 제외하고 바다 위에만 별도 반경 레이어를 표시합니다.</p>
                        <div class="button-grid toggle-grid">
                            <button id="koreaOceanRadiusOnButton" type="button" onclick="applyKoreaOceanRadiusMask()">대한민국1000NM(바다만) ON</button>
                            <button id="koreaOceanRadiusOffButton" class="toggle-off" type="button" onclick="removeKoreaOceanRadiusMask()">대한민국1000NM(바다만) OFF</button>
                        </div>
                        <span id="koreaOceanRadiusControls" class="nm-circle-controls active">
                            <strong>바다반경</strong>
                            반경 <input id="koreaOceanRadiusNm" type="number" min="1" step="10" value="1000" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="중심 좌표 기준 바다 반경(해리)">
                            NM
                            색 <input id="koreaOceanRadiusColor" type="color" value="#22e6a8" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="바다만 반경 색상">
                            투명 <input id="koreaOceanRadiusAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.25" oninput="redrawKoreaOceanRadiusMaskFromInputs()" title="바다만 반경 투명도">
                        </span>
                        <div class="button-row action-row">
                            <button id="moveKoreaOceanRadiusButton" class="action-button" type="button" onclick="moveToKoreaOceanRadiusMask()">1000NM(바다만)으로 이동</button>
                        </div>
                    </div> -->
                </div>
            </section>

            <section id="trackControlPanel" class="drawer-panel">
                <div class="control-section">
                    <h3>시나리오 실행</h3>
                    <p class="control-note">레바논에서 군수물자를 싣고 접근한 15척 선박이 시간차를 두고 선박 대기구역까지 이동합니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="scenarioOneStartButton" type="button" onclick="startScenarioOneShip()">시나리오1</button>
                        <button id="scenarioOneStopButton" class="toggle-off" type="button" onclick="stopScenarioOneFleet()">시나리오1 종료</button>
                    </div>
                </div>
                <div class="control-section">
                    <h3>샘플 선박</h3>
                    <p class="control-note">테스트용 랜덤 선박입니다. AIS 선박을 켜면 샘플 선박은 자동으로 꺼집니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="sampleShipOnPanelButton" type="button" onclick="startShipPrototype()">샘플 선박 ON</button>
                        <button id="sampleShipOffPanelButton" class="toggle-off" type="button" onclick="stopShipPrototype()">샘플 선박 OFF</button>
                        <button id="shipSpeedPanelButton" class="action-button" type="button" onclick="toggleShipSpeedMode()">선박 속도 x1/x6</button>
                        <button id="shipTrailPanelButton" type="button" onclick="toggleShipTrail()">항적 ON/OFF</button>
                        <button id="shipStatsPanelButton" class="action-button" type="button" onclick="showShipTrackStats()">항적 통계</button>
                        <button id="sampleShipHistoryPanelButton" class="action-button" type="button" onclick="showSelectedSampleShipTrackHistory()">선택 샘플 항적보기</button>
                        <button id="moveSampleShipPanelButton" class="action-button" type="button" onclick="moveToShip()">선박으로 이동</button>
                    </div>
                </div>
                <div class="control-section">
                    <h3>AIS 선박</h3>
                    <p class="control-note">AISStream 백엔드에 저장된 실제 수신 좌표를 점으로 표시합니다. 샘플 선박과 동시에 표시하지 않도록 구성했습니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="aisShipOnPanelButton" type="button" onclick="startAisShips()">AIS 선박 ON</button>
                        <button id="aisShipOffPanelButton" class="toggle-off" type="button" onclick="stopAisShips()">AIS 선박 OFF</button>
                        <button id="aisShipStatusPanelButton" class="action-button" type="button" onclick="checkAisShipStatus()">AIS 상태 확인</button>
                        <button id="aisShipHistoryPanelButton" class="action-button" type="button" onclick="showSelectedAisShipTrackHistory()">선택 AIS 항적보기</button>
                        <button id="moveAisShipsPanelButton" class="action-button" type="button" onclick="moveToAisShips()">AIS 선박으로 이동</button>
                    </div>
                </div>
            </section>

            <section id="statsControlPanel" class="drawer-panel">
                <div class="control-section">
                    <h3>통계 대시보드</h3>
                    <div class="stats-menu-list">
                        <button id="yeongilZoneStatsButton" type="button" onclick="showYeongilZoneShipStats()">
                            <strong>항로 및 영역별 선박 척수 통계</strong>
                            <span>항로별/영역별 집계</span>
                        </button>
                        <!-- 
                        <button class="stats-menu-placeholder" type="button" onclick="alert('선종별 통계는 이후 선박 속성 연동 시 활성화됩니다.')">
                            <strong>선종별 통계</strong>
                            <span>선종 분류 확장 영역</span>
                        </button>
                        -->
                        <button id="yeongilCargoStatsMenuButton" type="button" onclick="showYeongilMilitaryCargoStats()">
                            <strong>군수물자별 통계</strong>
                            <span>탄약·의료·유류 등 톤수 집계</span>
                        </button>
                    </div>
                </div>
            </section>

            <section id="backgroundControlPanel" class="drawer-panel">
                <div class="control-section">
                    <h3>전역 해양 마스크</h3>
                    <p class="control-note">전 세계 해역 가림막 타일을 켜고 끕니다. manifest 기반으로 서버가 필요한 PNG 타일을 생성합니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="globalOceanMaskOnPanelButton" type="button" onclick="applyGlobalOceanMask()">전역 해양 마스크 ON</button>
                        <button id="globalOceanMaskOffPanelButton" class="toggle-off" type="button" onclick="removeGlobalOceanMask()">전역 해양 마스크 OFF</button>
                        <button id="globalOceanMaskStatusPanelButton" class="action-button" type="button" onclick="checkGlobalOceanMaskDebug()">마스크 상태 확인</button>
                        <button id="globalOceanMaskMovePanelButton" class="action-button" type="button" onclick="moveToGlobalOceanMaskBounds()">데이터 영역으로 이동</button>
                    </div>
                    <p class="control-note endpoint-note"><code>/api/global-ocean-tiles/sea_mask/debug</code></p>
                </div>
                <!-- ICE-CONCEPT START -->
                <div class="control-section ice-concept-section">
                    <h3>개념 해빙 (PoC)</h3>
                    <p class="control-note">실측 해빙 API가 아닌, 북극해 개념 영역을 반투명으로 표시합니다. 발표·데모용이며 항해 지시가 아닙니다.</p>
                    <div class="button-grid toggle-grid">
                        <button id="iceConceptOnPanelButton" type="button" onclick="applyIceConcept()">개념 해빙 ON</button>
                        <button id="iceConceptOffPanelButton" class="toggle-off" type="button" onclick="removeIceConcept()">개념 해빙 OFF</button>
                        <button id="moveIceConceptPanelButton" class="action-button" type="button" onclick="moveToIceConcept()">북극 해빙으로 이동</button>
                    </div>
                    <span id="iceConceptControls" class="ice-concept-controls control-disabled">
                        <strong>표시</strong>
                        색 <input id="iceConceptColor" type="color" value="#b8d9ee" oninput="redrawIceConceptFromInputs()" title="개념 해빙 색상">
                        투명 <input id="iceConceptAlpha" class="alpha-input" type="number" min="0.05" max="0.75" step="0.05" value="0.30" oninput="redrawIceConceptFromInputs()" title="개념 해빙 투명도">
                    </span>
                    <p class="control-note ice-concept-disclaimer">※ Display skeleton only — not NSIDC/Copernicus sea-ice data.</p>
                </div>
                <!-- ICE-CONCEPT END -->
            </section>
        </div>
    </aside>
    <div id="aisShipDetailModal" class="ais-modal-backdrop" onclick="closeAisShipDetailPopup()">
        <div class="ais-modal" onclick="event.stopPropagation()">
            <div class="ais-modal-header">
                <div>
                    <small>AIS VESSEL DETAIL</small>
                    <h2 id="aisShipDetailTitle" class="ais-modal-title">선박 정보</h2>
                </div>
                <button class="ais-modal-close" type="button" onclick="closeAisShipDetailPopup()" aria-label="AIS 상세 닫기">×</button>
            </div>
            <div id="aisShipDetailBody" class="ais-detail-grid"></div>
        </div>
    </div>
    <div id="yeongilZoneShipStatsModal" class="ais-modal-backdrop floating-ship-modal" onclick="closeYeongilZoneShipStats()">
        <div id="yeongilZoneShipStatsWindow" class="ais-modal zone-ship-stats-modal" onclick="event.stopPropagation()">
            <div id="yeongilZoneShipStatsDragHandle" class="ais-modal-header">
                <div>
                    <small>YEONGIL ZONE STATS</small>
                    <h2 class="ais-modal-title">항로 및 영역별 선박 척수 통계</h2>
                    <p class="ship-track-subtitle">Last update <span id="yeongilZoneStatsUpdatedAt">--:--:--</span></p>
                </div>
                <button class="ais-modal-close" type="button" onclick="closeYeongilZoneShipStats()" aria-label="선박 구역 통계 닫기">×</button>
            </div>
            <div class="zone-ship-stats-body">
                <div class="zone-stats-overview">
                    <div>
                        <span>추적 선박</span>
                        <strong id="yeongilZoneStatsTotalShips">0</strong>
                    </div>
                    <div>
                        <span>추적 드론</span>
                        <strong id="yeongilZoneStatsDroneTotal">0</strong>
                    </div>
                    <div>
                        <span>대기구역</span>
                        <strong id="yeongilZoneStatsWaitingShips">0</strong>
                    </div>
                    <div>
                        <span>안전구역</span>
                        <strong id="yeongilZoneStatsSafeShips">0</strong>
                    </div>
                    <div>
                        <span>구역 밖</span>
                        <strong id="yeongilZoneStatsOutsideShips">0</strong>
                    </div>
                </div>
                <p class="control-note zone-stats-registry-note">집계 대상은 레지스트리에 등록된 시나리오/정박 선박·드론입니다. 1차 샘플 1만 대·AIS는 기본 제외됩니다.</p>

                <div class="zone-stats-section">
                    <div class="zone-stats-section-head">
                        <h3>항로별</h3>
                        <span>확장 예정</span>
                    </div>
                    <table class="zone-stats-table zone-stats-table-grouped">
                        <thead>
                            <tr>
                                <th rowspan="2">항로</th>
                                <th rowspan="2">총 선박</th>
                                <th colspan="2">선종별</th>
                            </tr>
                            <tr>
                                <th>일반/여객</th>
                                <th>화물/작업</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>다무포 진입 항로</td>
                                <td id="yeongilRouteStatsEntryTotal">0</td>
                                <td id="yeongilRouteStatsEntryPassenger">0</td>
                                <td id="yeongilRouteStatsEntryCargo">0</td>
                            </tr>
                            <tr>
                                <td>항만 입구 → 퇴항 TSS</td>
                                <td id="yeongilRouteStatsHarborExitTotal">0</td>
                                <td id="yeongilRouteStatsHarborExitPassenger">0</td>
                                <td id="yeongilRouteStatsHarborExitCargo">0</td>
                            </tr>
                            <tr>
                                <td>퇴항 TSS → 안전구역</td>
                                <td id="yeongilRouteStatsExitSafeTotal">0</td>
                                <td id="yeongilRouteStatsExitSafePassenger">0</td>
                                <td id="yeongilRouteStatsExitSafeCargo">0</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="zone-stats-section">
                    <div class="zone-stats-section-head">
                        <h3>영역별</h3>
                        <span>실시간 집계</span>
                    </div>
                    <table class="zone-stats-table zone-stats-table-grouped">
                        <thead>
                            <tr>
                                <th rowspan="2">영역</th>
                                <th rowspan="2">총 선박</th>
                                <th colspan="2">선종별</th>
                            </tr>
                            <tr>
                                <th>일반/여객</th>
                                <th>화물/작업</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td>선박 대기구역</td>
                                <td id="yeongilAreaStatsWaitingTotal">0</td>
                                <td id="yeongilAreaStatsWaitingPassenger">0</td>
                                <td id="yeongilAreaStatsWaitingCargo">0</td>
                            </tr>
                            <tr>
                                <td>선박 안전구역</td>
                                <td id="yeongilAreaStatsSafeTotal">0</td>
                                <td id="yeongilAreaStatsSafePassenger">0</td>
                                <td id="yeongilAreaStatsSafeCargo">0</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div class="track-history-actions">
                    <button id="yeongilZoneShipStatsRefreshButton" class="zone-stats-refresh-button" type="button" onclick="refreshYeongilZoneShipStatsFromButton(this)">새로고침</button>
                </div>
            </div>
        </div>
    </div>
    <div id="yeongilCargoStatsModal" class="ais-modal-backdrop floating-ship-modal" onclick="closeYeongilMilitaryCargoStats()">
        <div id="yeongilCargoStatsWindow" class="ais-modal zone-ship-stats-modal" onclick="event.stopPropagation()">
            <div id="yeongilCargoStatsDragHandle" class="ais-modal-header">
                <div>
                    <small>YEONGIL CARGO STATS</small>
                    <h2 class="ais-modal-title">군수물자별 통계</h2>
                    <p class="ship-track-subtitle">Last update <span id="yeongilCargoStatsUpdatedAt">--:--:--</span></p>
                </div>
                <button class="ais-modal-close" type="button" onclick="closeYeongilMilitaryCargoStats()" aria-label="군수물자 통계 닫기">×</button>
            </div>
            <div class="zone-ship-stats-body">
                <p class="control-note zone-stats-registry-note">시나리오·정박 선박의 군수물자 cargoItems 톤수를 영역·항로별로 집계합니다.</p>
                <div class="zone-stats-section">
                    <table class="zone-stats-table zone-stats-table-wide">
                        <thead>
                            <tr>
                                <th>물자</th>
                                <th>선박 수</th>
                                <th>총 톤수</th>
                                <th>대기구역</th>
                                <th>안전구역</th>
                                <th>항로</th>
                            </tr>
                        </thead>
                        <tbody id="yeongilCargoStatsBody"></tbody>
                    </table>
                </div>
                <div class="track-history-actions">
                    <button id="yeongilCargoStatsRefreshButton" class="zone-stats-refresh-button" type="button" onclick="refreshYeongilMilitaryCargoStatsFromButton(this)">새로고침</button>
                </div>
            </div>
        </div>
    </div>
    <div id="vmap"></div>
</div>

<script type="text/javascript">
    window.VWORLD_APP_CONFIG = {
        contextPath: "<%= request.getContextPath() %>",
        globalOceanMaskTileUrl: "<%= request.getContextPath() %>/api/global-ocean-tiles/sea_mask/{z}/{x}/{y}.png",
        globalOceanMaskDebugUrl: "<%= request.getContextPath() %>/api/global-ocean-tiles/sea_mask/debug",
        koreaOceanRadiusTileUrl: "<%= request.getContextPath() %>/api/global-ocean-tiles/sea_mask/korea-radius/{z}/{x}/{y}.png",
        koreaOceanRadiusDebugUrl: "<%= request.getContextPath() %>/api/global-ocean-tiles/sea_mask/korea-radius/debug",
        arcticRoutesUrl: "<%= request.getContextPath() %>/data/routes/arctic_routes.geojson",
        shipModelUrl: "<%= request.getContextPath() %>/Cruiseship.glb",
        shipCargoModelUrl: "<%= request.getContextPath() %>/ship1.glb",
        droneModelUrl: "<%= request.getContextPath() %>/drone.glb",
        shipRouteCheckUrl: "<%= request.getContextPath() %>/api/global-ocean-tiles/sea_mask/route-check",
        aisShipLatestUrl: "<%= request.getContextPath() %>/api/ships/latest",
        aisShipStatusUrl: "<%= request.getContextPath() %>/api/ships/status",
        aisShipTrackUrlTemplate: "<%= request.getContextPath() %>/api/ships/{vesselId}/track",
        /* ICE-CONCEPT START */
        iceConceptGeoJsonUrl: "<%= request.getContextPath() %>/data/ice/arctic_ice_concept.geojson",
        /* ICE-CONCEPT END */
        /* POHANG TSS LAYER START */
        pohangTssBaseUrl: "<%= request.getContextPath() %>/api/pohang/tss/",
        pohangTssDebugUrl: "<%= request.getContextPath() %>/api/pohang/tss/debug",
        /* POHANG TSS LAYER END */
        /* YEONGIL ENTRY ROUTE START */
        yeongilEntryRouteUrl: "<%= request.getContextPath() %>/data/routes/yeongil_entry_route.geojson",
        yeongilHarborEntranceToExitTssRouteUrl: "<%= request.getContextPath() %>/data/routes/yeongil_harbor_entrance_to_exit_tss_route.geojson",
        yeongilExitTssToSafeZoneRouteUrl: "<%= request.getContextPath() %>/data/routes/yeongil_exit_tss_to_safe_zone_route.geojson"
        /* YEONGIL ENTRY ROUTE END */
    };
</script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/app-state.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/shared-utils.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/control-panel.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/ocean-mask.js"></script>
<!-- ICE-CONCEPT START -->
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/ice-concept.js"></script>
<!-- ICE-CONCEPT END -->
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/arctic-routes.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/korea-radius.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/pohang-tss.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-exit-tss.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-simple-route-layer.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-harbor-entrance-to-exit-tss-route.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-exit-tss-to-safe-zone-route.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-entry-route.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-waiting-zone.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-safe-zone.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-berth-zones.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-scenario-routes.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-trackable-registry.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-berth-static-ships.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/ships.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-scenario-one.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-trackable-popup.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/yeongil-zone-ship-stats.js"></script>
<script type="text/javascript" src="<%= request.getContextPath() %>/js/vworld/drones.js"></script>
</body>
</html>
