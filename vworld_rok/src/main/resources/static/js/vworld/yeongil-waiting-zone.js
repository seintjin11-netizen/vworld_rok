/**************************************************************************
 * YEONGIL SHIP WAITING ZONE LAYER START
 * - 다두포 진입 항로 ~ TSS 사이 원형 선박 대기구역 (시나리오 가이드)
 * - 상태/상수: app-state.js YEONGIL SHIP WAITING ZONE 블록
 * - UI: index.jsp zoneControlPanel
 **************************************************************************/

    // index.jsp 입력값 → 반경/색/투명도 객체
    function readYeongilWaitingZoneSettings() {
        return {
            radiusNm: readNonNegativeNumber("yeongilWaitingZoneRadiusNm", YEONGIL_WAITING_ZONE_DEFAULT_RADIUS_NM),
            color: parseCesiumColor(readCssColor("yeongilWaitingZoneColor", "#00c8ff"), "#00c8ff"),
            alpha: readClampedNumber("yeongilWaitingZoneAlpha", 0.34, 0.08, 0.75)
        };
    }

    // 레이어 ON — 기존 entity 제거 후 재생성
    function applyYeongilWaitingZone(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }

        removeYeongilWaitingZone(false);
        addYeongilWaitingZone(readYeongilWaitingZoneSettings());
        yeongilWaitingZoneVisible = yeongilWaitingZoneEntities.length > 0;
        updateYeongilWaitingZoneUi();
        requestSceneRender();
        if (moveAfterLoad) {
            moveToYeongilWaitingZone();
        }
    }

    // 레이어 OFF — entity 전부 제거
    function removeYeongilWaitingZone(requestRender) {
        if (viewer && viewer.entities) {
            for (var i = 0; i < yeongilWaitingZoneEntities.length; i++) {
                try {
                    viewer.entities.remove(yeongilWaitingZoneEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        yeongilWaitingZoneEntities = [];
        yeongilWaitingZoneVisible = false;
        updateYeongilWaitingZoneUi();
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // UI 슬라이더/색상 변경 시 즉시 재그리기
    function redrawYeongilWaitingZoneFromInputs() {
        if (!yeongilWaitingZoneVisible || !viewer || !viewer.entities) {
            updateYeongilWaitingZoneUi();
            return;
        }
        applyYeongilWaitingZone(false);
    }

    // 원 polygon + 테두리 + 콜아웃 + 라벨 entity 생성
    function addYeongilWaitingZone(settings) {
        var radiusMeters = Math.max(50.0, settings.radiusNm * NAUTICAL_MILE_METERS);
        var center = YEONGIL_WAITING_ZONE_CENTER;
        var ring = buildYeongilWaitingZoneRing(center.lon, center.lat, radiusMeters);
        if (ring.length < 3) {
            return;
        }

        var fillColor = settings.color;
        var outlineColor = settings.color.withAlpha(0.98);
        var fillPositions = buildYeongilWaitingZoneCartesianPositions(ring, YEONGIL_WAITING_ZONE_HEIGHT.fill);
        var outlinePositions = buildYeongilWaitingZoneCartesianPositions(
            ring.concat([ring[0]]),
            YEONGIL_WAITING_ZONE_HEIGHT.outline
        );

        var polygon = viewer.entities.add({
            name: "Yeongil ship waiting zone",
            polygon: {
                hierarchy: new Cesium.PolygonHierarchy(fillPositions),
                perPositionHeight: true,
                material: new Cesium.ColorMaterialProperty(fillColor.withAlpha(settings.alpha)),
                outline: false,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilWaitingZoneEntities.push(polygon);

        var outline = viewer.entities.add({
            name: "Yeongil ship waiting zone outline",
            polyline: {
                positions: outlinePositions,
                width: 3,
                clampToGround: false,
                material: outlineColor,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilWaitingZoneEntities.push(outline);

        var callout = buildYeongilWaitingZoneCalloutPoints(radiusMeters);
        var calloutHeight = resolveYeongilWaitingZoneCalloutHeight();
        var labelHeight = resolveYeongilWaitingZoneLabelHeight();
        var calloutLine = viewer.entities.add({
            name: "Yeongil ship waiting zone label callout",
            polyline: {
                positions: buildYeongilWaitingZoneCalloutLinePositions(callout, calloutHeight, labelHeight),
                width: 1.5,
                clampToGround: false,
                material: outlineColor,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilWaitingZoneEntities.push(calloutLine);

        var label = viewer.entities.add({
            name: "Yeongil ship waiting zone label",
            position: Cesium.Cartesian3.fromDegrees(
                callout.end.lon,
                callout.end.lat,
                labelHeight
            ),
            label: {
                text: "\uc120\ubc15 \ub300\uae30\uad6c\uc5ed",
                font: "bold 15px sans-serif",
                fillColor: Cesium.Color.WHITE,
                outlineColor: outlineColor,
                outlineWidth: 4,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString("#071624").withAlpha(0.58),
                horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
                pixelOffset: new Cesium.Cartesian2(12, 0),
                verticalOrigin: Cesium.VerticalOrigin.CENTER,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 85000.0)
            }
        });
        yeongilWaitingZoneEntities.push(label);
    }

    // 콜아웃 3점 계산 — 반경 변경 시에도 라벨이 원 밖에 유지되도록 knee 거리 포함
    function buildYeongilWaitingZoneCalloutPoints(radiusMeters) {
        var center = YEONGIL_WAITING_ZONE_CENTER;
        var startBearing = 45.0;   // 원 둘레 출발 방위 (북동)
        var kneeBearing = 25.0;    // knee 방위 — start보다 북쪽으로 살짝 당김
        var endBearing = 90.0;     // knee → end 동쪽 수평 구간

        var start = computeYeongilWaitingZoneDestination(center.lon, center.lat, startBearing, radiusMeters);
        var kneeDistanceMeters = radiusMeters + Math.max(260.0, radiusMeters * 0.32);
        var knee = computeYeongilWaitingZoneDestination(center.lon, center.lat, kneeBearing, kneeDistanceMeters);
        var labelDistanceMeters = 200.0;
        var end = computeYeongilWaitingZoneDestination(knee.lon, knee.lat, endBearing, labelDistanceMeters);
        return {
            start: start,
            knee: knee,
            end: end
        };
    }

    // 중심+반경 → 72분할 원형 ring (lon/lat 배열)
    function buildYeongilWaitingZoneRing(centerLon, centerLat, radiusMeters) {
        var ring = [];
        var segmentCount = 72;
        for (var i = 0; i < segmentCount; i++) {
            var bearing = (360.0 * i) / segmentCount;
            var point = computeYeongilWaitingZoneDestination(centerLon, centerLat, bearing, radiusMeters);
            ring.push(point);
        }
        return ring;
    }

    // 방위각+거리 → 목적지 lon/lat (korea-radius.computeDestinationLonLat 우선 사용)
    function computeYeongilWaitingZoneDestination(lon, lat, bearingDegrees, distanceMeters) {
        if (typeof computeDestinationLonLat === "function") {
            return computeDestinationLonLat(lon, lat, bearingDegrees, distanceMeters);
        }
        var radius = 6371008.8;
        var angularDistance = distanceMeters / radius;
        var bearing = Cesium.Math.toRadians(bearingDegrees);
        var lat1 = Cesium.Math.toRadians(lat);
        var lon1 = Cesium.Math.toRadians(lon);
        var lat2 = Math.asin(
            Math.sin(lat1) * Math.cos(angularDistance)
            + Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing)
        );
        var lon2 = lon1 + Math.atan2(
            Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
            Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
        );
        return {
            lon: normalizeLongitudeDegrees(Cesium.Math.toDegrees(lon2)),
            lat: Cesium.Math.toDegrees(lat2)
        };
    }

    // lon/lat ring → Cesium Cartesian3 (고도 고정)
    function buildYeongilWaitingZoneCartesianPositions(ring, height) {
        var positions = [];
        for (var i = 0; i < ring.length; i++) {
            positions.push(Cesium.Cartesian3.fromDegrees(ring[i].lon, ring[i].lat, height));
        }
        return positions;
    }

    function resolveYeongilWaitingZoneCalloutHeight() {
        if (YEONGIL_WAITING_ZONE_HEIGHT.callout != null) {
            return YEONGIL_WAITING_ZONE_HEIGHT.callout;
        }
        return YEONGIL_WAITING_ZONE_HEIGHT.outline;
    }

    function resolveYeongilWaitingZoneLabelHeight() {
        if (YEONGIL_WAITING_ZONE_HEIGHT.label != null) {
            return YEONGIL_WAITING_ZONE_HEIGHT.label;
        }
        return resolveYeongilWaitingZoneCalloutHeight();
    }

    // start→knee→end(콜아웃 고도) + end(라벨 고도) 수직 구간으로 텍스트 박스와 연결
    function buildYeongilWaitingZoneCalloutLinePositions(callout, calloutHeight, labelHeight) {
        var positions = [
            Cesium.Cartesian3.fromDegrees(callout.start.lon, callout.start.lat, calloutHeight),
            Cesium.Cartesian3.fromDegrees(callout.knee.lon, callout.knee.lat, calloutHeight),
            Cesium.Cartesian3.fromDegrees(callout.end.lon, callout.end.lat, calloutHeight)
        ];
        if (Math.abs(labelHeight - calloutHeight) > 0.01) {
            positions.push(Cesium.Cartesian3.fromDegrees(callout.end.lon, callout.end.lat, labelHeight));
        }
        return positions;
    }

    // 카메라 flyTo — 구역 중심
    function moveToYeongilWaitingZone() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!yeongilWaitingZoneVisible) {
            applyYeongilWaitingZone(true);
            return;
        }
        var settings = readYeongilWaitingZoneSettings();
        var radiusMeters = Math.max(50.0, settings.radiusNm * NAUTICAL_MILE_METERS);
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
                YEONGIL_WAITING_ZONE_CENTER.lon,
                YEONGIL_WAITING_ZONE_CENTER.lat,
                Math.max(9000.0, radiusMeters * 18.0)
            ),
            orientation: {
                heading: Cesium.Math.toRadians(0.0),
                pitch: Cesium.Math.toRadians(-62.0),
                roll: 0.0
            },
            duration: 1.1
        });
    }

    // 버튼 active/disabled 동기화
    function updateYeongilWaitingZoneUi() {
        setButtonActive("yeongilWaitingZoneOnButton", yeongilWaitingZoneVisible);
        setButtonActive("yeongilWaitingZoneOffButton", !yeongilWaitingZoneVisible);
        setElementDisabled("yeongilWaitingZoneMoveButton", !yeongilWaitingZoneVisible);
        setElementDisabled("yeongilWaitingZoneRadiusNm", !yeongilWaitingZoneVisible);
        setElementDisabled("yeongilWaitingZoneColor", !yeongilWaitingZoneVisible);
        setElementDisabled("yeongilWaitingZoneAlpha", !yeongilWaitingZoneVisible);
    }
/**************************************************************************
 * YEONGIL SHIP WAITING ZONE LAYER END
 **************************************************************************/
