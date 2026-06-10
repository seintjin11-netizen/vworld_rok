/**************************************************************************
     * Shared numeric, color, and coordinate helpers START
     **************************************************************************/

    // 숫자 input 값을 읽되 음수나 비정상 값이면 fallback을 반환한다.
    function readNonNegativeNumber(id, fallback) {
        var el = document.getElementById(id);
        if (!el) {
            return fallback;
        }
        var value = Number(el.value);
        if (isNaN(value) || value < 0) {
            value = fallback;
        }
        return value;
    }

    // 숫자 input 값을 min/max 범위 안으로 보정해 반환한다.
    function readClampedNumber(id, fallback, min, max) {
        var value = readNonNegativeNumber(id, fallback);
        if (value < min) {
            return min;
        }
        if (value > max) {
            return max;
        }
        return value;
    }

    // color input 값을 읽고 값이 없으면 fallback 색상을 반환한다.
    function readCssColor(id, fallback) {
        var el = document.getElementById(id);
        if (!el || !el.value) {
            return fallback;
        }
        return el.value;
    }

    // CSS 색상 문자열을 Cesium.Color로 변환하고 실패하면 fallback을 사용한다.
    function parseCesiumColor(value, fallback) {
        try {
            return Cesium.Color.fromCssColorString(value || fallback);
        } catch (e) {
            return Cesium.Color.fromCssColorString(fallback);
        }
    }

    // 경도를 -180~180도 범위로 정규화한다.
    function normalizeLongitudeDegrees(lon) {
        var value = lon;
        while (value < -180.0) {
            value += 360.0;
        }
        while (value > 180.0) {
            value -= 360.0;
        }
        return value;
    }

    // 숫자를 min/max 범위 안으로 제한한다.
    function clampNumber(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    // Cesium requestRender 모드에서도 변경 사항이 즉시 반영되도록 렌더를 요청한다.
    function requestSceneRender() {
        if (viewer && viewer.scene && viewer.scene.requestRender) {
            viewer.scene.requestRender();
        }
    }

    // Cesium/VWorld 기본 더블클릭 줌이 사용자 정의 선박 선택 카메라 이동과 겹치지 않게 비활성화한다.
    function disableDefaultDoubleClickZoom() {
        if (!viewer || !viewer.screenSpaceEventHandler || !Cesium.ScreenSpaceEventType) {
            return;
        }
        try {
            viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
        } catch (e) {
            console.warn("default double-click zoom disable failed", e);
        }
    }

    /**************************************************************************
     * Shared numeric, color, and coordinate helpers END
     **************************************************************************/
