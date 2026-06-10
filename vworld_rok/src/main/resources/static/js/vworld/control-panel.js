/**************************************************************************
     * Application bootstrap and shared drawer UI START
     **************************************************************************/

    // 페이지 로드가 끝나면 VWorld 지도 초기화를 시작한다.
    window.onload = function () {
        initMap();
    };

    var controlDrawerReady = false;
    var activeControlPanel = null;

    // 상단 툴바의 주요 버튼을 드로어 내부 슬롯으로 옮기고 초기 UI 상태를 맞춘다.
    function setupControlDrawer() {
        if (controlDrawerReady) {
            return;
        }
        moveElementToSlot("arcticNsrOnButton", "slotArcticNsrOn");
        moveElementToSlot("arcticNwpOnButton", "slotArcticNwpOn");
        moveElementToSlot("arcticTsrOnButton", "slotArcticTsrOn");
        moveElementToSlot("arcticAbrOnButton", "slotArcticAbrOn");
        moveElementToSlot("arcticCorridorControls", "slotArcticCorridorControls");
        // 육지까지 가리는 대한민국 중심 원 반경 기능 주석:
        // 해당 UI는 제거했고, 현재 권역 반경은 koreaOceanRadiusControls(바다만) 기준으로 운용.
        // moveElementToSlot("koreaNmCircleOnButton", "slotKoreaNmCircleOn");
        // moveElementToSlot("koreaNmCircleControls", "slotKoreaNmCircleControls");
        controlDrawerReady = true;
        updateShipModeUi();
        updateArcticRouteUi();
        updateKoreaNmCircleUi();
        updatePohangTssUi();
        if (typeof updateYeongilExitTssUi === "function") {
            updateYeongilExitTssUi();
        }
        if (typeof updateYeongilBerthZonesUi === "function") {
            updateYeongilBerthZonesUi();
        }
        if (typeof updateYeongilWaitingZoneUi === "function") {
            updateYeongilWaitingZoneUi();
        }
        if (typeof updateYeongilSafeZoneUi === "function") {
            updateYeongilSafeZoneUi();
        }
        updateKoreaNmCircleShipStats();
    }

    // 기존 DOM 요소를 지정된 드로어 슬롯으로 이동한다.
    function moveElementToSlot(elementId, slotId) {
        var element = document.getElementById(elementId);
        var slot = document.getElementById(slotId);
        if (element && slot && element.parentNode !== slot) {
            slot.appendChild(element);
        }
    }

    // 좌측 컨트롤 드로어를 열고 선택한 패널(route/track/background)을 활성화한다.
    function openControlPanel(panelName) {
        setupControlDrawer();
        var drawer = document.getElementById("controlDrawer");
        if (drawer && drawer.classList.contains("open") && activeControlPanel === panelName) {
            closeControlPanel();
            return;
        }
        activeControlPanel = panelName;
        if (drawer) {
            drawer.classList.add("open");
            drawer.setAttribute("aria-hidden", "false");
        }
        setActiveControlPanel(panelName);
    }

    // 좌측 컨트롤 드로어를 닫고 상단 패널 버튼 상태를 해제한다.
    function closeControlPanel() {
        activeControlPanel = null;
        var drawer = document.getElementById("controlDrawer");
        if (drawer) {
            drawer.classList.remove("open");
            drawer.setAttribute("aria-hidden", "true");
        }
        clearControlPanelButtonStates();
        setTimeout(function () {
            if (!activeControlPanel) {
                setActiveControlPanel(null);
            }
        }, 230);
    }

    // 상단 패널 탭 버튼들의 active 상태를 모두 제거한다.
    function clearControlPanelButtonStates() {
        setButtonActive("panelRouteButton", false);
        setButtonActive("panelZoneButton", false);
        setButtonActive("panelTrackButton", false);
        setButtonActive("panelAreaButton", false);
        setButtonActive("panelStatsButton", false);
        setButtonActive("panelBackgroundButton", false);
    }

    // 현재 선택된 패널만 보이게 하고 패널 제목과 탭 active 상태를 동기화한다.
    function setActiveControlPanel(panelName) {
        var panelMap = {
            route: { panelId: "routeControlPanel", buttonId: "panelRouteButton", title: "항로관리" },
            zone: { panelId: "zoneControlPanel", buttonId: "panelZoneButton", title: "구역관리" },
            track: { panelId: "trackControlPanel", buttonId: "panelTrackButton", title: "항적관리" },
            area: { panelId: "areaControlPanel", buttonId: "panelAreaButton", title: "권역관리" },
            stats: { panelId: "statsControlPanel", buttonId: "panelStatsButton", title: "통계관리" },
            background: { panelId: "backgroundControlPanel", buttonId: "panelBackgroundButton", title: "배경관리" }
        };
        var title = document.getElementById("controlPanelTitle");
        for (var key in panelMap) {
            if (!panelMap.hasOwnProperty(key)) {
                continue;
            }
            var panel = document.getElementById(panelMap[key].panelId);
            var button = document.getElementById(panelMap[key].buttonId);
            var isActive = key === panelName;
            if (panel) {
                if (isActive) {
                    panel.classList.add("active");
                } else {
                    panel.classList.remove("active");
                }
            }
            if (button) {
                if (isActive) {
                    button.classList.add("active");
                } else {
                    button.classList.remove("active");
                }
            }
            if (isActive && title) {
                title.innerHTML = panelMap[key].title;
            }
        }
    }

    // 단일 버튼에 active 클래스를 켜거나 끈다.
    function setButtonActive(buttonId, active) {
        var button = document.getElementById(buttonId);
        if (!button) {
            return;
        }
        if (active) {
            button.classList.add("active");
        } else {
            button.classList.remove("active");
        }
    }

    // 단일 입력/버튼 요소의 disabled 상태와 보조 클래스를 동기화한다.
    function setElementDisabled(elementId, disabled) {
        var element = document.getElementById(elementId);
        if (!element) {
            return;
        }
        element.disabled = !!disabled;
        if (disabled) {
            element.classList.add("disabled");
        } else {
            element.classList.remove("disabled");
        }
    }

    // 여러 입력이 들어 있는 컨트롤 묶음을 통째로 활성/비활성 처리한다.
    function setControlGroupDisabled(elementId, disabled) {
        var group = document.getElementById(elementId);
        if (!group) {
            return;
        }
        if (disabled) {
            group.classList.add("control-disabled");
        } else {
            group.classList.remove("control-disabled");
        }
        var fields = group.querySelectorAll("input, select, textarea, button");
        for (var i = 0; i < fields.length; i++) {
            fields[i].disabled = !!disabled;
        }
    }

    // 현재 화면에 보관 중인 AIS 선박 point 개수를 계산한다.
    function countAisShipEntries() {
        var count = 0;
        for (var key in aisShipById) {
            if (aisShipById.hasOwnProperty(key)) {
                count++;
            }
        }
        return count;
    }

    // 샘플 선박, AIS 선박, 해양 마스크 관련 버튼들의 활성/비활성 상태를 한 번에 갱신한다.
    function updateShipModeUi() {
        var sampleActive = shipFleet.length > 0 || !!shipTimer;
        var aisShipVisible = aisShipEnabled && countAisShipEntries() > 0;
        setButtonActive("sampleShipOnPanelButton", sampleActive);
        setButtonActive("sampleShipOffPanelButton", !sampleActive);
        setButtonActive("aisShipOnPanelButton", aisShipEnabled);
        setButtonActive("aisShipOffPanelButton", !aisShipEnabled);
        setButtonActive("shipTrailPanelButton", shipTrailVisible);
        setButtonActive("globalOceanMaskOnPanelButton", !!globalOceanMaskLayer);
        setButtonActive("globalOceanMaskOffPanelButton", !globalOceanMaskLayer);
        setButtonActive("koreaOceanRadiusOnButton", !!koreaOceanRadiusLayer);
        setButtonActive("koreaOceanRadiusOffButton", !koreaOceanRadiusLayer);
        setElementDisabled("moveKoreaOceanRadiusButton", !koreaOceanRadiusLayer);
        setControlGroupDisabled("koreaOceanRadiusControls", !koreaOceanRadiusLayer);
        setElementDisabled("shipSpeedPanelButton", !sampleActive);
        setElementDisabled("shipTrailPanelButton", !sampleActive);
        setElementDisabled("shipStatsPanelButton", !sampleActive);
        setElementDisabled("sampleShipHistoryPanelButton", !sampleActive);
        setElementDisabled("moveSampleShipPanelButton", !sampleActive);
        setElementDisabled("aisShipHistoryPanelButton", !aisShipVisible);
        setElementDisabled("moveAisShipsPanelButton", !aisShipVisible);
        setElementDisabled("globalOceanMaskMovePanelButton", !globalOceanMaskLayer);
        updateKoreaNmCircleShipStats();
    }

    /**************************************************************************
     * Application bootstrap and shared drawer UI END
     **************************************************************************/
