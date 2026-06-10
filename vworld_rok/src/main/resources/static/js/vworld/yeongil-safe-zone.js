/**************************************************************************
 * YEONGIL SAFE ZONE LAYER START
 * - 영일만항 밖 원형 안전구역 (시나리오 가이드)
 * - 대기구역(yeongil-waiting-zone.js)과 독립 — Codex 원형 주석 도구와도 분리
 * - 상태/상수: app-state.js YEONGIL SAFE ZONE 블록
 **************************************************************************/

    // index.jsp 입력값 → 반경/색/투명도 객체
    function readYeongilSafeZoneSettings() {
        return {
            radiusNm: readNonNegativeNumber("yeongilSafeZoneRadiusNm", YEONGIL_SAFE_ZONE_DEFAULT_RADIUS_NM),
            color: parseCesiumColor(readCssColor("yeongilSafeZoneColor", "#b86bff"), "#b86bff"),
            alpha: readClampedNumber("yeongilSafeZoneAlpha", 0.34, 0.08, 0.75)
        };
    }

    // 레이어 ON
    function applyYeongilSafeZone(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }

        removeYeongilSafeZone(false);
        addYeongilSafeZone(readYeongilSafeZoneSettings());
        yeongilSafeZoneVisible = yeongilSafeZoneEntities.length > 0;
        updateYeongilSafeZoneUi();
        requestSceneRender();
        if (moveAfterLoad) {
            moveToYeongilSafeZone();
        }
    }

    // 레이어 OFF
    function removeYeongilSafeZone(requestRender) {
        if (viewer && viewer.entities) {
            for (var i = 0; i < yeongilSafeZoneEntities.length; i++) {
                try {
                    viewer.entities.remove(yeongilSafeZoneEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        yeongilSafeZoneEntities = [];
        yeongilSafeZoneVisible = false;
        updateYeongilSafeZoneUi();
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // UI 입력 변경 시 재그리기
    function redrawYeongilSafeZoneFromInputs() {
        if (!yeongilSafeZoneVisible || !viewer || !viewer.entities) {
            updateYeongilSafeZoneUi();
            return;
        }
        applyYeongilSafeZone(false);
    }

    // 원 polygon + 테두리 + 콜아웃 + 라벨 entity 생성
    function addYeongilSafeZone(settings) {
        var radiusMeters = Math.max(50.0, settings.radiusNm * NAUTICAL_MILE_METERS);
        var center = YEONGIL_SAFE_ZONE_CENTER;
        var ring = buildYeongilSafeZoneRing(center.lon, center.lat, radiusMeters);
        if (ring.length < 3) {
            return;
        }

        var fillColor = settings.color;
        var outlineColor = settings.color.withAlpha(0.98);
        var fillPositions = buildYeongilSafeZoneCartesianPositions(ring, YEONGIL_SAFE_ZONE_HEIGHT.fill);
        var outlinePositions = buildYeongilSafeZoneCartesianPositions(
            ring.concat([ring[0]]),
            YEONGIL_SAFE_ZONE_HEIGHT.outline
        );

        var polygon = viewer.entities.add({
            name: "Yeongil safe zone",
            polygon: {
                hierarchy: new Cesium.PolygonHierarchy(fillPositions),
                perPositionHeight: true,
                material: new Cesium.ColorMaterialProperty(fillColor.withAlpha(settings.alpha)),
                outline: false,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilSafeZoneEntities.push(polygon);

        var outline = viewer.entities.add({
            name: "Yeongil safe zone outline",
            polyline: {
                positions: outlinePositions,
                width: 3,
                clampToGround: false,
                material: outlineColor,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilSafeZoneEntities.push(outline);

        var callout = buildYeongilSafeZoneCalloutPoints(radiusMeters);
        var calloutHeight = resolveYeongilSafeZoneCalloutHeight();
        var labelHeight = resolveYeongilSafeZoneLabelHeight();
        var calloutLine = viewer.entities.add({
            name: "Yeongil safe zone label callout",
            polyline: {
                positions: buildYeongilSafeZoneCalloutLinePositions(callout, calloutHeight, labelHeight),
                width: 1.5,
                clampToGround: false,
                material: outlineColor,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilSafeZoneEntities.push(calloutLine);

        var label = viewer.entities.add({
            name: "Yeongil safe zone label",
            position: Cesium.Cartesian3.fromDegrees(
                callout.end.lon,
                callout.end.lat,
                labelHeight
            ),
            label: {
                text: "\uc120\ubc15 \uc548\uc804\uad6c\uc5ed",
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
        yeongilSafeZoneEntities.push(label);
    }

    // 콜아웃 3점 — app-state.js YEONGIL_SAFE_ZONE_CALLOUT_* 상수 참조
    function buildYeongilSafeZoneCalloutPoints(radiusMeters) {
        var center = YEONGIL_SAFE_ZONE_CENTER;
        var calloutBearing = YEONGIL_SAFE_ZONE_CALLOUT_BEARING;
        var kneeBearing = calloutBearing + (YEONGIL_SAFE_ZONE_CALLOUT_KNEE_BEARING_OFFSET || 0.0);
        var endBearing = YEONGIL_SAFE_ZONE_CALLOUT_END_BEARING;
        var start = computeYeongilSafeZoneDestination(center.lon, center.lat, calloutBearing, radiusMeters);
        var kneeDistanceMeters = radiusMeters + Math.max(260.0, radiusMeters * 0.32);
        var knee = computeYeongilSafeZoneDestination(center.lon, center.lat, kneeBearing, kneeDistanceMeters);
        var labelDistanceMeters = Math.max(180.0, radiusMeters * 0.28);
        var end = computeYeongilSafeZoneDestination(knee.lon, knee.lat, endBearing, labelDistanceMeters);
        return {
            start: start,
            knee: knee,
            end: end
        };
    }

    // 중심+반경 → 원형 ring
    function buildYeongilSafeZoneRing(centerLon, centerLat, radiusMeters) {
        var ring = [];
        var segmentCount = 72;
        for (var i = 0; i < segmentCount; i++) {
            var bearing = (360.0 * i) / segmentCount;
            ring.push(computeYeongilSafeZoneDestination(centerLon, centerLat, bearing, radiusMeters));
        }
        return ring;
    }

    // 방위각+거리 → 목적지 lon/lat
    function computeYeongilSafeZoneDestination(lon, lat, bearingDegrees, distanceMeters) {
        if (typeof computeDestinationLonLat === "function") {
            return computeDestinationLonLat(lon, lat, bearingDegrees, distanceMeters);
        }
        var earthRadius = 6371008.8;
        var angularDistance = distanceMeters / earthRadius;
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

    // lon/lat ring → Cartesian3
    function buildYeongilSafeZoneCartesianPositions(ring, height) {
        var positions = [];
        for (var i = 0; i < ring.length; i++) {
            positions.push(Cesium.Cartesian3.fromDegrees(ring[i].lon, ring[i].lat, height));
        }
        return positions;
    }

    function resolveYeongilSafeZoneCalloutHeight() {
        if (YEONGIL_SAFE_ZONE_HEIGHT.callout != null) {
            return YEONGIL_SAFE_ZONE_HEIGHT.callout;
        }
        return YEONGIL_SAFE_ZONE_HEIGHT.outline;
    }

    function resolveYeongilSafeZoneLabelHeight() {
        if (YEONGIL_SAFE_ZONE_HEIGHT.label != null) {
            return YEONGIL_SAFE_ZONE_HEIGHT.label;
        }
        return resolveYeongilSafeZoneCalloutHeight();
    }

    // start→knee→end(콜아웃 고도) + end(라벨 고도) 수직 구간으로 텍스트 박스와 연결
    function buildYeongilSafeZoneCalloutLinePositions(callout, calloutHeight, labelHeight) {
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

    // 카메라 flyTo
    function moveToYeongilSafeZone() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!yeongilSafeZoneVisible) {
            applyYeongilSafeZone(true);
            return;
        }
        var settings = readYeongilSafeZoneSettings();
        var radiusMeters = Math.max(50.0, settings.radiusNm * NAUTICAL_MILE_METERS);
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
                YEONGIL_SAFE_ZONE_CENTER.lon,
                YEONGIL_SAFE_ZONE_CENTER.lat,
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
    function updateYeongilSafeZoneUi() {
        setButtonActive("yeongilSafeZoneOnButton", yeongilSafeZoneVisible);
        setButtonActive("yeongilSafeZoneOffButton", !yeongilSafeZoneVisible);
        setElementDisabled("yeongilSafeZoneMoveButton", !yeongilSafeZoneVisible);
        setElementDisabled("yeongilSafeZoneRadiusNm", !yeongilSafeZoneVisible);
        setElementDisabled("yeongilSafeZoneColor", !yeongilSafeZoneVisible);
        setElementDisabled("yeongilSafeZoneAlpha", !yeongilSafeZoneVisible);
    }
/**************************************************************************
 * YEONGIL SAFE ZONE LAYER END
 **************************************************************************/
