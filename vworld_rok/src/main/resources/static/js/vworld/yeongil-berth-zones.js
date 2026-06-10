/**************************************************************************
 * YEONGIL BERTH ZONE LAYER START
 * - 영일만항 내 접안/적재 제1~4구역 (시나리오 가이드 — 공식 계선 한계 아님)
 * - capsule(캡슐) 형상 — center/heading/length/width로 좌표 튜닝
 * - 상태/상수: app-state.js YEONGIL BERTH ZONE 블록
 **************************************************************************/

    // 구역별 정의 — id/라벨/색/형상/중심좌표/방향/크기
    var YEONGIL_BERTH_ZONE_DEFINITIONS = [
        {
            id: "zone1",
            label: "\uc81c1\uad6c\uc5ed",
            subLabel: "\uacbd\ub7c9/\uc6b0\uc120",
            color: "#d900a8",
            outline: "#65004f",
            shape: "capsule",
            center: [129.43296, 36.11304],
            heading: 89.0,
            length: 176.5,
            width: 51.0
        },
        {
            id: "zone2",
            label: "\uc81c2\uad6c\uc5ed",
            subLabel: "\uc18c\ud615/\uc911\ud615",
            color: "#18d2c4",
            outline: "#006c66",
            shape: "capsule",
            center: [129.43155, 36.11195],
            heading: 1.0,
            length: 162.0,
            width: 89.0
        },
        {
            id: "zone3",
            label: "\uc81c3\uad6c\uc5ed",
            subLabel: "\uc911\ub7c9/\uc77c\ubc18",
            color: "#f0c400",
            outline: "#735d00",
            shape: "capsule",
            center: [129.433442, 36.11070],
            heading: 89.0,
            length: 260.0,
            width: 84.0
        },
        {
            id: "zone4",
            label: "\uc81c4\uad6c\uc5ed",
            subLabel: "\ub300\ud615/\uc911\ub7c9",
            color: "#9a8f00",
            outline: "#5a5100",
            shape: "capsule",
            center: [129.43722, 36.11070],
            heading: 89.0,
            length: 420.0,
            width: 92.0
        }
    ];

    // index.jsp 투명도 슬라이더
    function readYeongilBerthZoneAlpha() {
        return readClampedNumber("yeongilBerthZoneAlpha", 0.38, 0.08, 0.75);
    }

    // 레이어 ON — 4구역 순회 생성
    function applyYeongilBerthZones(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }

        removeYeongilBerthZones(false);
        yeongilBerthZoneBounds = null;

        var alpha = readYeongilBerthZoneAlpha();
        for (var i = 0; i < YEONGIL_BERTH_ZONE_DEFINITIONS.length; i++) {
            addYeongilBerthZone(YEONGIL_BERTH_ZONE_DEFINITIONS[i], alpha);
        }
        if (typeof applyYeongilBerthStaticShips === "function") {
            applyYeongilBerthStaticShips(false);
        }

        yeongilBerthZoneVisible = yeongilBerthZoneEntities.length > 0;
        updateYeongilBerthZonesUi();
        requestSceneRender();
        if (moveAfterLoad) {
            moveToYeongilBerthZones();
        }
    }

    // 레이어 OFF
    function removeYeongilBerthZones(requestRender) {
        if (viewer && viewer.entities) {
            for (var i = 0; i < yeongilBerthZoneEntities.length; i++) {
                try {
                    viewer.entities.remove(yeongilBerthZoneEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        yeongilBerthZoneEntities = [];
        yeongilBerthZoneVisible = false;
        yeongilBerthZoneBounds = null;
        if (typeof removeYeongilBerthStaticShips === "function") {
            removeYeongilBerthStaticShips(false);
        }
        updateYeongilBerthZonesUi();
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // 투명도 변경 시 재그리기
    function redrawYeongilBerthZonesFromInputs() {
        if (!yeongilBerthZoneVisible || !viewer || !viewer.entities) {
            updateYeongilBerthZonesUi();
            return;
        }
        applyYeongilBerthZones(false);
    }

    // 구역 1개 — polygon + outline + 라벨
    function addYeongilBerthZone(zone, alpha) {
        var ring = buildYeongilBerthZoneRing(zone);
        if (!ring || ring.length < 3) {
            return;
        }

        var fillColor = parseCesiumColor(zone.color, "#f0c400");
        var outlineColor = parseCesiumColor(zone.outline || zone.color, zone.color || "#f0c400");
        var positions = buildYeongilBerthCartesianPositions(ring, YEONGIL_BERTH_ZONE_HEIGHT.fill);
        var outlinePositions = buildYeongilBerthCartesianPositions(
            ring.concat([ring[0]]),
            YEONGIL_BERTH_ZONE_HEIGHT.outline
        );

        var polygon = viewer.entities.add({
            name: "Yeongil berth " + zone.id,
            polygon: {
                hierarchy: new Cesium.PolygonHierarchy(positions),
                perPositionHeight: true,
                material: new Cesium.ColorMaterialProperty(fillColor.withAlpha(alpha)),
                outline: false,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilBerthZoneEntities.push(polygon);

        var outline = viewer.entities.add({
            name: "Yeongil berth " + zone.id + " outline",
            polyline: {
                positions: outlinePositions,
                width: 4,
                clampToGround: false,
                material: outlineColor.withAlpha(0.95),
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilBerthZoneEntities.push(outline);

        addYeongilBerthZoneLabel(zone, computeYeongilBerthRingCenter(ring), outlineColor);
    }

    // zone 정의 → ring — coordinates 직접 지정 or capsule 생성
    function buildYeongilBerthZoneRing(zone) {
        if (zone.coordinates) {
            return buildYeongilBerthCoordinateRing(zone.coordinates);
        }
        if (zone.shape === "polygon") {
            return [];
        }
        var center = zone.center || [0.0, 0.0];
        return buildYeongilBerthCapsuleRing(
            Number(center[0]),
            Number(center[1]),
            zone.heading || 90.0,
            zone.length || 500.0,
            zone.width || 120.0
        );
    }

    // WGS84 좌표 배열 → ring
    function buildYeongilBerthCoordinateRing(coordinates) {
        var ring = [];
        for (var i = 0; i < coordinates.length; i++) {
            var lon = Number(coordinates[i][0]);
            var lat = Number(coordinates[i][1]);
            if (isNaN(lon) || isNaN(lat)) {
                continue;
            }
            expandYeongilBerthZoneBounds(lon, lat);
            ring.push({ lon: lon, lat: lat });
        }
        return ring;
    }

    // 캡슐(양끝 반원 + 직선) ring — heading=장축 방위
    function buildYeongilBerthCapsuleRing(centerLon, centerLat, headingDegrees, lengthMeters, widthMeters) {
        var ring = [];
        var heading = Cesium.Math.toRadians(headingDegrees);
        var forward = { east: Math.sin(heading), north: Math.cos(heading) };
        var right = { east: Math.cos(heading), north: -Math.sin(heading) };
        var radius = Math.max(20.0, widthMeters * 0.5);
        var straight = Math.max(0.0, lengthMeters - widthMeters);
        var halfStraight = straight * 0.5;
        var front = {
            east: forward.east * halfStraight,
            north: forward.north * halfStraight
        };
        var back = {
            east: -forward.east * halfStraight,
            north: -forward.north * halfStraight
        };
        var segments = 14;

        for (var i = 0; i <= segments; i++) {
            var frontAngle = Math.PI * i / segments;
            ring.push(offsetYeongilBerthLonLat(centerLon, centerLat,
                front.east + Math.cos(frontAngle) * right.east * radius + Math.sin(frontAngle) * forward.east * radius,
                front.north + Math.cos(frontAngle) * right.north * radius + Math.sin(frontAngle) * forward.north * radius
            ));
        }
        for (var j = 0; j <= segments; j++) {
            var backAngle = Math.PI * j / segments;
            ring.push(offsetYeongilBerthLonLat(centerLon, centerLat,
                back.east - Math.cos(backAngle) * right.east * radius - Math.sin(backAngle) * forward.east * radius,
                back.north - Math.cos(backAngle) * right.north * radius - Math.sin(backAngle) * forward.north * radius
            ));
        }
        return ring;
    }

    // 중심에서 동/북 방향 미터 오프셋 → lon/lat (근사)
    function offsetYeongilBerthLonLat(centerLon, centerLat, eastMeters, northMeters) {
        var lat = centerLat + northMeters / 111320.0;
        var lonMeters = 111320.0 * Math.cos(Cesium.Math.toRadians(centerLat));
        var lon = centerLon + eastMeters / lonMeters;
        expandYeongilBerthZoneBounds(lon, lat);
        return { lon: lon, lat: lat };
    }

    // lon/lat ring → Cartesian3
    function buildYeongilBerthCartesianPositions(ring, height) {
        var positions = [];
        for (var i = 0; i < ring.length; i++) {
            positions.push(Cesium.Cartesian3.fromDegrees(ring[i].lon, ring[i].lat, height));
        }
        return positions;
    }

    // ring 꼭짓점 평균 → 라벨 위치
    function computeYeongilBerthRingCenter(ring) {
        var lonSum = 0.0;
        var latSum = 0.0;
        for (var i = 0; i < ring.length; i++) {
            lonSum += ring[i].lon;
            latSum += ring[i].lat;
        }
        return {
            lon: lonSum / ring.length,
            lat: latSum / ring.length
        };
    }

    // 구역명 + 선종 서브라벨
    function addYeongilBerthZoneLabel(zone, center, color) {
        var text = zone.label;
        if (zone.subLabel) {
            text += "\n" + zone.subLabel;
        }
        var label = viewer.entities.add({
            name: "Yeongil berth " + zone.id + " label",
            position: Cesium.Cartesian3.fromDegrees(
                center.lon,
                center.lat,
                YEONGIL_BERTH_ZONE_HEIGHT.label
            ),
            label: {
                text: text,
                font: "bold 15px sans-serif",
                fillColor: Cesium.Color.WHITE,
                outlineColor: color,
                outlineWidth: 4,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString("#071624").withAlpha(0.58),
                pixelOffset: new Cesium.Cartesian2(0, -12),
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 30000.0)
            }
        });
        yeongilBerthZoneEntities.push(label);
    }

    // flyTo용 bounds 누적
    function expandYeongilBerthZoneBounds(lon, lat) {
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        if (!yeongilBerthZoneBounds) {
            yeongilBerthZoneBounds = { west: lon, south: lat, east: lon, north: lat };
            return;
        }
        yeongilBerthZoneBounds.west = Math.min(yeongilBerthZoneBounds.west, lon);
        yeongilBerthZoneBounds.south = Math.min(yeongilBerthZoneBounds.south, lat);
        yeongilBerthZoneBounds.east = Math.max(yeongilBerthZoneBounds.east, lon);
        yeongilBerthZoneBounds.north = Math.max(yeongilBerthZoneBounds.north, lat);
    }

    // 카메라 flyTo — 4구역 전체 맞춤
    function moveToYeongilBerthZones() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!yeongilBerthZoneVisible) {
            applyYeongilBerthZones(true);
            return;
        }

        var lon = YEONGIL_BERTH_ZONE_FOCUS.lon;
        var lat = YEONGIL_BERTH_ZONE_FOCUS.lat;
        var height = YEONGIL_BERTH_ZONE_FOCUS.height;
        if (yeongilBerthZoneBounds) {
            lon = (yeongilBerthZoneBounds.west + yeongilBerthZoneBounds.east) / 2.0;
            lat = (yeongilBerthZoneBounds.south + yeongilBerthZoneBounds.north) / 2.0;
            var lonSpan = Math.max(0.003, yeongilBerthZoneBounds.east - yeongilBerthZoneBounds.west);
            var latSpan = Math.max(0.003, yeongilBerthZoneBounds.north - yeongilBerthZoneBounds.south);
            height = Math.max(5200.0, Math.max(lonSpan, latSpan) * 330000.0);
        }
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
            orientation: {
                heading: Cesium.Math.toRadians(0.0),
                pitch: Cesium.Math.toRadians(-78.0),
                roll: 0.0
            },
            duration: 1.1
        });
    }

    // 버튼 active/disabled 동기화
    function updateYeongilBerthZonesUi() {
        setButtonActive("yeongilBerthZonesOnButton", yeongilBerthZoneVisible);
        setButtonActive("yeongilBerthZonesOffButton", !yeongilBerthZoneVisible);
        setElementDisabled("yeongilBerthZonesMoveButton", !yeongilBerthZoneVisible);
        setElementDisabled("yeongilBerthZoneAlpha", !yeongilBerthZoneVisible);
    }
/**************************************************************************
 * YEONGIL BERTH ZONE LAYER END
 **************************************************************************/
