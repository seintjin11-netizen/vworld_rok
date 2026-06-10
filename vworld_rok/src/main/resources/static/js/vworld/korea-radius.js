/**************************************************************************
     * Korea 1000NM radius layer START (kept separate from route and ship logic)
     **************************************************************************/
    // 육지까지 가리는 대한민국 중심 원 반경 기능 주석:
    // 기존 Cesium ellipse 원은 더 이상 새로 만들지 않는다.
    // 남아 있는 레거시 호출은 현재 사용하는 바다만 반경 마스크로 위임한다.
    function applyKoreaNmCircle() {
        clearKoreaNmCircleEntities();
        koreaNmCircleVisible = false;
        if (typeof applyKoreaOceanRadiusMask === "function") {
            applyKoreaOceanRadiusMask();
            return;
        }
        updateKoreaNmCircleUi();
        refreshKoreaNmCircleShipHighlights();
        requestSceneRender();
    }

    // 육지까지 가리는 대한민국 중심 원 반경 기능 주석:
    // 레거시 입력 변경은 바다만 반경이 켜져 있을 때만 현재 레이어를 다시 그린다.
    function redrawKoreaNmCircleFromInputs() {
        if (koreaOceanRadiusLayer && typeof redrawKoreaOceanRadiusMaskFromInputs === "function") {
            redrawKoreaOceanRadiusMaskFromInputs();
            return;
        }
        refreshKoreaNmCircleShipHighlights();
    }

    // 육지까지 가리는 대한민국 중심 원 반경 기능 주석:
    // 예전 Cesium ellipse 생성 함수는 직접 호출되어도 아무 레이어를 만들지 않게 막아둔다.
    function addKoreaNmCircle(radiusNm, color, alpha) {
        return;
    }

    // 지구 반대편이나 수평선 너머에서는 대한민국 반경 원이 화면 위로 비쳐 보이지 않게 숨긴다.
    function setupKoreaNmCircleCameraVisibility() {
        if (koreaNmCircleVisibilityHookInstalled || !viewer || !viewer.scene || !viewer.scene.preRender) {
            return;
        }
        viewer.scene.preRender.addEventListener(updateKoreaNmCircleCameraVisibility);
        koreaNmCircleVisibilityHookInstalled = true;
    }

    // 원 전체가 카메라 기준 지구 반대편으로 넘어간 경우에만 원/라벨 entity 전체를 숨긴다.
    function updateKoreaNmCircleCameraVisibility() {
        if (!viewer || !viewer.camera || !koreaNmCircleEntities.length) {
            return;
        }
        var shouldShow = true;
        try {
            var radiusNm = readNonNegativeNumber("koreaNmCircleRadiusNm", KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM);
            var radiusMeters = Math.max(1.0, radiusNm) * NAUTICAL_MILE_METERS;
            var circleAngularDegrees = Cesium.Math.toDegrees(radiusMeters / 6371008.8);
            var visibleAngularLimit = 90.0 + circleAngularDegrees + KOREA_NM_CIRCLE_VISIBILITY_MARGIN_DEGREES;
            var centerSurface = Cesium.Cartesian3.fromDegrees(
                KOREA_NM_CIRCLE_CENTER.lon,
                KOREA_NM_CIRCLE_CENTER.lat,
                0.0
            );
            if (Cesium.Cartesian3 && viewer.camera.positionWC) {
                var cameraNormal = Cesium.Cartesian3.normalize(
                    viewer.camera.positionWC,
                    new Cesium.Cartesian3()
                );
                var centerNormal = Cesium.Cartesian3.normalize(centerSurface, new Cesium.Cartesian3());
                var dot = Cesium.Cartesian3.dot(cameraNormal, centerNormal);
                dot = Math.max(-1.0, Math.min(1.0, dot));
                var surfaceAngleDegrees = Cesium.Math.toDegrees(Math.acos(dot));
                shouldShow = surfaceAngleDegrees <= visibleAngularLimit;
            }
        } catch (e) {
            shouldShow = true;
        }
        for (var i = 0; i < koreaNmCircleEntities.length; i++) {
            koreaNmCircleEntities[i].show = shouldShow;
        }
    }

    // 대한민국 중심에서 지정 반경만큼 떨어진 geodesic 원형 좌표들을 만든다.
    function buildKoreaNmCirclePositions(radiusMeters) {
        var positions = [];
        var segmentCount = Math.max(96, KOREA_NM_CIRCLE_SEGMENTS);
        for (var i = 0; i < segmentCount; i++) {
            var bearing = (360.0 * i) / segmentCount;
            var point = computeDestinationLonLat(
                KOREA_NM_CIRCLE_CENTER.lon,
                KOREA_NM_CIRCLE_CENTER.lat,
                bearing,
                radiusMeters
            );
            positions.push(Cesium.Cartesian3.fromDegrees(
                point.lon,
                point.lat,
                KOREA_NM_CIRCLE_HEIGHT_METERS
            ));
        }
        return positions;
    }

    // 시작 경위도에서 bearing/distance만큼 떨어진 목적지를 계산한다.
    function computeDestinationLonLat(lon, lat, bearingDegrees, distanceMeters) {
        var radius = 6371008.8;
        var angularDistance = distanceMeters / radius;
        var bearing = Cesium.Math.toRadians(bearingDegrees);
        var lat1 = Cesium.Math.toRadians(lat);
        var lon1 = Cesium.Math.toRadians(lon);
        var sinLat1 = Math.sin(lat1);
        var cosLat1 = Math.cos(lat1);
        var sinDistance = Math.sin(angularDistance);
        var cosDistance = Math.cos(angularDistance);

        var lat2 = Math.asin(
            sinLat1 * cosDistance + cosLat1 * sinDistance * Math.cos(bearing)
        );
        var lon2 = lon1 + Math.atan2(
            Math.sin(bearing) * sinDistance * cosLat1,
            cosDistance - sinLat1 * Math.sin(lat2)
        );

        return {
            lon: normalizeLongitudeDegrees(Cesium.Math.toDegrees(lon2)),
            lat: Cesium.Math.toDegrees(lat2)
        };
    }

    // 한국 연안 1000NM 원 제거 마스터
    function removeKoreaNmCircle() {
        clearKoreaNmCircleEntities();
        koreaNmCircleVisible = false;
        updateKoreaNmCircleUi();
        refreshKoreaNmCircleShipHighlights();
        requestSceneRender();
    }

    // 한국 연안 1000NM 원 제거 옵션 1: Cesium entity 목록을 실제 viewer에서 제거한다.
    function clearKoreaNmCircleEntities() {
        if (viewer && viewer.entities) {
            for (var i = 0; i < koreaNmCircleEntities.length; i++) {
                try {
                    viewer.entities.remove(koreaNmCircleEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        koreaNmCircleEntities = [];
    }

    // 대한민국 연안 원 관련 버튼, 이동 버튼, 입력 컨트롤 활성 상태를 갱신한다.
    function updateKoreaNmCircleUi() {
        var radiusZoneActive = isKoreaRadiusZoneActive();
        var onButton = document.getElementById("koreaNmCircleOnButton");
        if (onButton) {
            if (koreaNmCircleVisible) {
                onButton.classList.add("active");
            } else {
                onButton.classList.remove("active");
            }
        }
        setButtonActive("koreaNmCircleOffButton", !koreaNmCircleVisible);
        setElementDisabled("moveKoreaNmCircleButton", !koreaNmCircleVisible);
        setControlGroupDisabled("koreaNmCircleControls", !koreaNmCircleVisible);
        setControlGroupDisabled("koreaNmCircleShipControls", !radiusZoneActive);

        var controls = document.getElementById("koreaNmCircleControls");
        if (controls) {
            if (koreaNmCircleVisible) {
                controls.classList.add("active");
            } else {
                controls.classList.remove("active");
            }
        }
        var shipControls = document.getElementById("koreaNmCircleShipControls");
        if (shipControls) {
            if (radiusZoneActive) {
                shipControls.classList.add("active");
            } else {
                shipControls.classList.remove("active");
            }
        }
    }
    
    // 육지까지 가리는 대한민국 중심 원 반경 기능 주석:
    // 예전 "원으로 이동" 진입점은 현재 사용하는 바다만 반경 이동으로 연결한다.
    function moveToKoreaNmCircle() {
        if (typeof moveToKoreaOceanRadiusMask === "function") {
            moveToKoreaOceanRadiusMask();
        }
    }

    // 원 안 선박 강조색과 카운트를 현재 표시 상태에 맞게 다시 계산한다.
    function refreshKoreaNmCircleShipHighlights() {
        updateShipPointAppearances();
        updateAllAisShipPointAppearances();
        updateKoreaNmCircleShipStats();
        requestSceneRender();
    }

    // 현재 프론트가 보유한 샘플/AIS 선박 중 대한민국 반경 원 안에 있는 선박 수를 집계한다.
    function updateKoreaNmCircleShipStats() {
        var stats = {
            sampleTotal: 0,
            sampleInside: 0,
            aisTotal: 0,
            aisInside: 0
        };

        for (var i = 0; i < shipFleet.length; i++) {
            var ship = shipFleet[i];
            if (!ship || !ship.position) {
                continue;
            }
            stats.sampleTotal++;
            if (isCartesianInsideKoreaNmCircle(ship.position)) {
                stats.sampleInside++;
            }
        }

        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key)) {
                continue;
            }
            var current = aisShipById[key];
            if (!current || !current.position) {
                continue;
            }
            stats.aisTotal++;
            if (isCartesianInsideKoreaNmCircle(current.position)) {
                stats.aisInside++;
            }
        }

        setTextContent("koreaNmVisibleShipCount", String(stats.sampleTotal + stats.aisTotal));
        setTextContent("koreaNmInsideVisibleShipCount", String(stats.sampleInside + stats.aisInside));
        setTextContent("koreaNmInsideSampleShipCount", String(stats.sampleInside));
        setTextContent("koreaNmInsideAisShipCount", String(stats.aisInside));
    }

    // Cartesian 위치가 대한민국 반경 원 안에 있는지 확인한다.
    function isCartesianInsideKoreaNmCircle(position) {
        var lonLat = getLonLatFromCartesian(position);
        return !!lonLat && isLonLatInsideKoreaNmCircle(lonLat.lon, lonLat.lat);
    }

    // 경위도 위치가 대한민국 반경 원 안에 있는지 확인한다.
    function isLonLatInsideKoreaNmCircle(lon, lat) {
        if (!isKoreaRadiusZoneActive() || typeof lon !== "number" || typeof lat !== "number") {
            return false;
        }
        var radiusNm = getActiveKoreaRadiusNm();
        var radiusMeters = Math.max(1.0, radiusNm) * NAUTICAL_MILE_METERS;
        return computeSurfaceDistanceMeters(KOREA_NM_CIRCLE_CENTER, { lon: lon, lat: lat })
            <= radiusMeters + KOREA_NM_CIRCLE_BOUNDARY_TOLERANCE_METERS;
    }

    function isKoreaRadiusZoneActive() {
        return !!koreaNmCircleVisible || !!koreaOceanRadiusLayer;
    }

    function getActiveKoreaRadiusNm() {
        if (koreaOceanRadiusLayer && !koreaNmCircleVisible) {
            return getKoreaOceanRadiusNm();
        }
        return getKoreaNmCircleRadiusNm();
    }

    function getKoreaNmCircleRadiusNm() {
        var radiusNm = readNonNegativeNumber("koreaNmCircleRadiusNm", KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM);
        return radiusNm <= 0 ? KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM : radiusNm;
    }

    function getKoreaOceanRadiusNm() {
        var radiusNm = readNonNegativeNumber("koreaOceanRadiusNm", KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM);
        return radiusNm <= 0 ? KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM : radiusNm;
    }

    // 두 경위도 점 사이의 WGS84 지표면 거리(m)를 계산한다.
    function computeSurfaceDistanceMeters(a, b) {
        try {
            if (Cesium.EllipsoidGeodesic && Cesium.Cartographic) {
                var start = Cesium.Cartographic.fromDegrees(a.lon, a.lat);
                var end = Cesium.Cartographic.fromDegrees(b.lon, b.lat);
                return new Cesium.EllipsoidGeodesic(start, end).surfaceDistance;
            }
        } catch (e) {
            // Fallback to the existing fast approximation.
        }
        return approximateDistanceMeters(a, b);
    }

    // Cesium Cartesian 위치를 경위도 객체로 변환한다.
    function getLonLatFromCartesian(position) {
        if (!position) {
            return null;
        }
        try {
            var cartographic = Cesium.Cartographic.fromCartesian(position);
            if (!cartographic) {
                return null;
            }
            return {
                lon: Cesium.Math.toDegrees(cartographic.longitude),
                lat: Cesium.Math.toDegrees(cartographic.latitude)
            };
        } catch (e) {
            return null;
        }
    }

    // 대한민국 반경 원 안 선박 강조색을 읽는다.
    function getKoreaNmCircleShipInsideColor() {
        return parseCesiumColor(
            readCssColor("koreaNmCircleShipInsideColor", KOREA_NM_CIRCLE_SHIP_INSIDE_COLOR),
            KOREA_NM_CIRCLE_SHIP_INSIDE_COLOR
        );
    }

    // GLB 모델에도 원 안 선박 강조색을 적용한다.
    function applyKoreaNmCircleModelStyle(model, insideCircle) {
        if (!model) {
            return;
        }
        if (insideCircle) {
            model.color = getKoreaNmCircleShipInsideColor().withAlpha(0.9);
            if (Cesium.ColorBlendMode) {
                model.colorBlendMode = Cesium.ColorBlendMode.MIX;
                model.colorBlendAmount = 0.48;
            }
        } else {
            model.color = Cesium.Color.WHITE;
            if (Cesium.ColorBlendMode) {
                model.colorBlendMode = Cesium.ColorBlendMode.MIX;
                model.colorBlendAmount = 0.0;
            }
        }
    }

    // 단순 textContent 갱신 helper다.
    function setTextContent(elementId, value) {
        var element = document.getElementById(elementId);
        if (element) {
            element.textContent = value;
        }
    }
    /**************************************************************************
     * Korea 1000NM radius layer END
     **************************************************************************/
